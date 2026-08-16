import "server-only";
import type { VtopSessionData } from "../../types";
import { VtopIntegrationError } from "../../types";
import { CookieJar, VtopHttpClient } from "./client";
import { fetchDirectAcademicEvents } from "./foundation";
import { parseWeeklyTimetableHtml } from "./parser";
import type { ParsedWeeklyTimetableEntry } from "./types";

interface CalendarDayEvent {
  title: string;
  startsAt: string;
  eventType?: string;
}

const dayOrder: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

function dateDayOfWeek(date: string) {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

function explicitDayOrder(titles: string[]) {
  for (const title of titles) {
    const match = title.match(/\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s+Day\s+Order\b/i);
    if (match) return dayOrder[match[1].toLowerCase()];
  }
  return undefined;
}

function lastInstructionalDate(events: CalendarDayEvent[], type: "lab" | "theory") {
  const matcher = type === "lab"
    ? /(?:LID|last\s+instructional\s+day)\s+for\s+lab\b/i
    : /(?:LID|last\s+instructional\s+day)\s+for\s+theory\b/i;
  return events.filter(event => matcher.test(event.title)).map(event => event.startsAt).sort().at(-1);
}

export function buildCalendarAwareSchedule(
  weeklyEntries: ParsedWeeklyTimetableEntry[],
  calendarEvents: CalendarDayEvent[],
) {
  const eventsByDate = new Map<string, CalendarDayEvent[]>();
  for (const event of calendarEvents) {
    const date = event.startsAt.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
    eventsByDate.set(date, [...(eventsByDate.get(date) ?? []), event]);
  }

  const labLastDay = lastInstructionalDate(calendarEvents, "lab");
  const theoryLastDay = lastInstructionalDate(calendarEvents, "theory");
  const occurrences = new Map<string, {
    courseId?: string;
    courseCode: string;
    courseTitle: string;
    date: string;
    startTime: string;
    endTime: string;
    slotName: string;
    venue?: string;
    faculty?: string;
    courseType: "Theory" | "Lab";
  }>();

  for (const [date, events] of eventsByDate) {
    const titles = events.map(event => event.title.trim());
    const isHoliday = events.some(event => event.eventType === "HOLIDAY" || /^holiday$/i.test(event.title.trim()));
    const isNonInstructional = titles.some(title => /^no\s+instructional\s+day\b/i.test(title));
    const isInstructional = titles.some(title => /\binstructional\s+day\b/i.test(title) && !/^no\s+/i.test(title));
    if (!isInstructional || isNonInstructional || isHoliday) continue;

    const effectiveDay = explicitDayOrder(titles) ?? dateDayOfWeek(date);
    for (const entry of weeklyEntries) {
      if (entry.dayOfWeek !== effectiveDay) continue;
      if (entry.courseType === "Lab" && labLastDay && date > labLastDay) continue;
      if (entry.courseType === "Theory" && theoryLastDay && date > theoryLastDay) continue;
      const identity = [date, entry.startTime, entry.endTime, entry.courseCode, entry.slotName, entry.venue ?? ""].join("\u001f");
      occurrences.set(identity, {
        courseId: entry.courseId,
        courseCode: entry.courseCode,
        courseTitle: entry.courseTitle,
        date,
        startTime: entry.startTime,
        endTime: entry.endTime,
        slotName: entry.slotName,
        venue: entry.venue,
        faculty: entry.faculty,
        courseType: entry.courseType,
      });
    }
  }

  return [...occurrences.values()].sort((a, b) =>
    a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime) || a.courseCode.localeCompare(b.courseCode));
}

export async function fetchDirectSchedule(
  session: VtopSessionData,
  semesterId = session.semesterId,
  options: { baseUrl?: string; fetch?: typeof fetch } = {},
) {
  if (!semesterId) throw new VtopIntegrationError("SEMESTER_UNAVAILABLE");
  const client = new VtopHttpClient(new CookieJar(session.cookies), options);
  const [timetableHtml, calendar] = await Promise.all([
    client.html(await client.postForm("/vtop/processViewTimeTable", {
      authorizedID: session.authorizedId,
      semesterSubId: semesterId,
      _csrf: session.csrf,
      x: Date.now().toString(),
    }, "/vtop/academics/common/StudentTimeTableChn", true)),
    fetchDirectAcademicEvents(session, semesterId, options),
  ]);
  const weeklyEntries = parseWeeklyTimetableHtml(timetableHtml);
  const schedule = buildCalendarAwareSchedule(weeklyEntries, calendar.calendarRes.events);
  return { scheduleRes: { semester: calendar.calendarRes.semester, schedule } };
}
