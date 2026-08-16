import { describe, expect, it } from "vitest";
import { calendarRange, indiaDateKey, parseIndiaDateTime } from "@/lib/calendar/date-time";
import {
  aggregateCalendarRecords,
  calendarItemDateKey,
  canEditCalendarItem,
  getCalendarItemsWithRepository,
  getTodayCalendarItemsWithRepository,
  getUpcomingCalendarItemsWithRepository,
  type CalendarRecords,
  type CalendarRepository,
} from "../calendar-service";

const emptyRecords = (): CalendarRecords => ({ classes: [], academicEvents: [], assignments: [], tasks: [], goals: [], meetings: [], personalEvents: [] });
const at = (day: string, time = "09:00") => parseIndiaDateTime(day, time);
const baseRecords = (): CalendarRecords => ({
  classes: [{ id: "class-1", source: "VTOP", courseId: "course-1", courseCode: "CSE2001", courseTitle: "Database Systems", startsAt: at("2026-08-17", "09:00"), endsAt: at("2026-08-17", "09:50"), venue: "SJT-101", slot: "A1" }],
  academicEvents: [{ id: "event-1", source: "VTOP", title: "CAT 1", description: null, startsAt: new Date("2026-08-19T00:00:00.000Z"), endsAt: null, allDay: true, kind: "CAT_1", category: "Exam" }],
  assignments: [{ id: "assignment-1", source: "VTOP", title: "DBMS Assignment", description: null, dueAt: at("2026-08-18", "14:00"), dueAllDay: false, status: "UPCOMING", courseId: "course-1", course: { code: "CSE2001" } }],
  tasks: [{ id: "task-1", source: "USER", title: "Study DSA", description: "Arrays", dueAt: at("2026-08-17", "20:00"), dueAllDay: false, status: "TODO", priority: 2 }],
  goals: [{ id: "goal-1", source: "USER", title: "Finish revision", description: null, goalDate: new Date("2026-08-17T00:00:00.000Z"), completedAt: null }],
  meetings: [{ id: "meeting-1", source: "USER", title: "Project meeting", description: "Sprint review", startsAt: at("2026-08-18", "17:00"), endsAt: at("2026-08-18", "18:00"), location: "Library" }],
  personalEvents: [{ id: "personal-1", source: "USER", title: "Call home", description: null, startsAt: at("2026-08-19", "19:00"), endsAt: null, location: null }],
});

function repository(recordsForUser: (userId: string) => CalendarRecords): CalendarRepository {
  return { load: async (userId) => recordsForUser(userId) };
}

describe("unified calendar aggregation", () => {
  it("aggregates every supported calendar source", () => {
    expect(aggregateCalendarRecords(baseRecords()).map(item => item.type)).toEqual(["GOAL", "CLASS", "TASK", "ASSIGNMENT", "MEETING", "ACADEMIC_EVENT", "PERSONAL_EVENT"]);
  });

  it("calculates an exact India-time month range", () => {
    const range = calendarRange("month", "2026-08-15");
    expect(range).toMatchObject({ startKey: "2026-08-01", endKey: "2026-09-01" });
    expect(range.from.toISOString()).toBe("2026-07-31T18:30:00.000Z");
  });

  it("calculates a Monday-to-Monday week range", () => {
    expect(calendarRange("week", "2026-08-19")).toMatchObject({ startKey: "2026-08-17", endKey: "2026-08-24" });
  });

  it("calculates a single-day range", () => {
    const range = calendarRange("day", "2026-08-17");
    expect(range.to.getTime() - range.from.getTime()).toBe(86_400_000);
  });

  it("returns upcoming items chronologically with a limit", async () => {
    const result = await getUpcomingCalendarItemsWithRepository("user-1", at("2026-08-17", "08:00"), 3, repository(() => baseRecords()));
    expect(result.map(item => item.title)).toEqual(["Finish revision", "Database Systems", "Study DSA"]);
  });

  it("returns today's combined items", async () => {
    const result = await getTodayCalendarItemsWithRepository("user-1", at("2026-08-17", "12:00"), repository(() => baseRecords()));
    expect(result.map(item => item.title)).toEqual(["Finish revision", "Database Systems", "Study DSA", "DBMS Assignment", "Project meeting", "CAT 1", "Call home"]);
  });

  it("passes only the authenticated user ID to the repository", async () => {
    const seen: string[] = [];
    const result = await getCalendarItemsWithRepository("user-2", { from: at("2026-08-17"), to: at("2026-08-20") }, repository(userId => { seen.push(userId); return userId === "user-2" ? baseRecords() : emptyRecords(); }));
    expect(seen).toEqual(["user-2"]);
    expect(result).toHaveLength(7);
  });

  it("marks VTOP records read-only", () => {
    expect(aggregateCalendarRecords(baseRecords()).filter(item => item.source === "VTOP").every(item => item.readOnly && !canEditCalendarItem(item))).toBe(true);
  });

  it("allows USER productivity records to be edited", () => {
    expect(aggregateCalendarRecords(baseRecords()).filter(item => item.source === "USER").every(canEditCalendarItem)).toBe(true);
  });

  it("keeps mixed VTOP and USER records distinguishable", () => {
    const sources = new Set(aggregateCalendarRecords(baseRecords()).map(item => item.source));
    expect(sources).toEqual(new Set(["VTOP", "USER"]));
  });

  it("normalizes assignments with course and status", () => {
    expect(aggregateCalendarRecords(baseRecords()).find(item => item.type === "ASSIGNMENT")).toMatchObject({ courseCode: "CSE2001", status: "UPCOMING", readOnly: true });
  });

  it("normalizes task priority and completion status", () => {
    expect(aggregateCalendarRecords(baseRecords()).find(item => item.type === "TASK")).toMatchObject({ priority: 2, status: "TODO", readOnly: false });
  });

  it("normalizes goals as all-day records", () => {
    expect(aggregateCalendarRecords(baseRecords()).find(item => item.type === "GOAL")).toMatchObject({ allDay: true, status: "TODO" });
  });

  it("normalizes meeting times, location, and notes", () => {
    expect(aggregateCalendarRecords(baseRecords()).find(item => item.type === "MEETING")).toMatchObject({ location: "Library", description: "Sprint review" });
  });

  it("normalizes personal events independently from meetings", () => {
    expect(aggregateCalendarRecords(baseRecords()).find(item => item.type === "PERSONAL_EVENT")?.id).toBe("PERSONAL_EVENT:personal-1");
  });

  it("includes CAT academic milestones without calculating them", () => {
    expect(aggregateCalendarRecords(baseRecords()).find(item => item.type === "ACADEMIC_EVENT")).toMatchObject({ category: "CAT_1", title: "CAT 1" });
  });

  it("preserves all-day dates without an India-time day shift", () => {
    const event = aggregateCalendarRecords(baseRecords()).find(item => item.type === "ACADEMIC_EVENT")!;
    expect(calendarItemDateKey(event)).toBe("2026-08-19");
  });

  it("places timed UTC instants on the correct India calendar date", () => {
    expect(indiaDateKey(new Date("2026-08-14T20:00:00.000Z"))).toBe("2026-08-15");
    expect(indiaDateKey(new Date("2026-08-15T18:29:59.000Z"))).toBe("2026-08-15");
    expect(indiaDateKey(new Date("2026-08-15T18:30:00.000Z"))).toBe("2026-08-16");
  });

  it("returns an empty calendar without placeholders", () => {
    expect(aggregateCalendarRecords(emptyRecords())).toEqual([]);
  });

  it("deduplicates repeated repository records by typed entity ID", () => {
    const records = baseRecords();
    records.tasks.push({ ...records.tasks[0] });
    const items = aggregateCalendarRecords(records);
    expect(items.filter(item => item.id === "TASK:task-1")).toHaveLength(1);
  });
});
