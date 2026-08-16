import "server-only";
import type { VtopSessionData } from "../../types";
import { VtopIntegrationError } from "../../types";
import { CookieJar, VtopHttpClient } from "./client";
import { parseCalendarHtml } from "./parser";

export function calendarMonths(semesterId: string) {
  const match = semesterId.match(/^[A-Z]{2}(\d{4})\d{2}(01|05|07)$/i);
  if (!match) throw new VtopIntegrationError("SEMESTER_UNAVAILABLE");
  const year = Number(match[1]);
  const next = year + 1;
  if (match[2] === "01") return ["JUL", "AUG", "SEP", "OCT", "NOV"].map(month => `01-${month}-${year}`);
  if (match[2] === "05") return [`01-DEC-${year}`, ...["JAN", "FEB", "MAR", "APR"].map(month => `01-${month}-${next}`)];
  return ["MAY", "JUN", "JUL"].map(month => `01-${month}-${next}`);
}

export async function fetchDirectAcademicEvents(
  session: VtopSessionData,
  semesterId = session.semesterId,
  options: { baseUrl?: string; fetch?: typeof fetch } = {},
) {
  if (!semesterId) throw new VtopIntegrationError("SEMESTER_UNAVAILABLE");
  const client = new VtopHttpClient(new CookieJar(session.cookies), options);
  const classGroupId = semesterId.endsWith("07") ? "ALL" : "ALL";
  const pages = await Promise.all(calendarMonths(semesterId).map(calDate =>
    client.postForm("/vtop/processViewCalendar", {
      authorizedID: session.authorizedId,
      semSubId: semesterId,
      calDate,
      classGroupId,
      _csrf: session.csrf,
      x: Date.now().toString(),
    }, "/vtop/open/page", true).then(response => client.html(response)),
  ));
  const uniqueEvents = new Map<string, ReturnType<typeof parseCalendarHtml>["events"][number]>();
  for (const event of pages.flatMap(page => parseCalendarHtml(page).events)) {
    const canonicalTitle = event.title.replace(/^\((.*)\)$/, "$1").trim().toLowerCase();
    const identity = `${event.date}:${canonicalTitle}`;
    const existing = uniqueEvents.get(identity);
    if (!existing || (/^\(.*\)$/.test(existing.title) && !/^\(.*\)$/.test(event.title))) uniqueEvents.set(identity, event);
  }
  const events = [...uniqueEvents.values()].map(event => ({
    title: event.title,
    startsAt: event.date,
    eventType: event.eventType,
    category: event.category,
  }));
  return { calendarRes: { semester: { semesterId, semesterName: semesterId }, events } };
}
