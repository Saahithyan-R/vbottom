import "server-only";
import { DataSource } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { calendarRange, indiaDateKey, todayDateKey } from "@/lib/calendar/date-time";
import { cachedJson, CACHE_TAGS } from "@/lib/server-cache";

export type CalendarItemType = "CLASS" | "ACADEMIC_EVENT" | "ASSIGNMENT" | "TASK" | "GOAL" | "MEETING" | "PERSONAL_EVENT";
export type CalendarItemSource = "VTOP" | "USER";

export interface CalendarItem {
  id: string;
  entityId: string;
  source: CalendarItemSource;
  type: CalendarItemType;
  title: string;
  description?: string;
  startsAt: Date;
  endsAt?: Date;
  allDay: boolean;
  courseId?: string;
  courseCode?: string;
  location?: string;
  status?: string;
  category?: string;
  priority?: number;
  readOnly: boolean;
}

export interface CalendarRange { from: Date; to: Date }

export interface CalendarRecords {
  classes: Array<{ id: string; source: CalendarItemSource; courseId: string | null; courseCode: string; courseTitle: string; startsAt: Date; endsAt: Date; venue: string | null; slot: string | null }>;
  academicEvents: Array<{ id: string; source: CalendarItemSource; title: string; description: string | null; startsAt: Date; endsAt: Date | null; allDay: boolean; kind: string; category: string | null }>;
  assignments: Array<{ id: string; source: CalendarItemSource; title: string; description: string | null; dueAt: Date | null; dueAllDay: boolean; status: string; courseId: string | null; course: { code: string } | null }>;
  tasks: Array<{ id: string; source: CalendarItemSource; title: string; description: string | null; dueAt: Date | null; dueAllDay: boolean; status: string; priority: number }>;
  goals: Array<{ id: string; source: CalendarItemSource; title: string; description: string | null; goalDate: Date; completedAt: Date | null }>;
  meetings: Array<{ id: string; source: CalendarItemSource; title: string; description: string | null; startsAt: Date; endsAt: Date | null; location: string | null }>;
  personalEvents: Array<{ id: string; source: CalendarItemSource; title: string; description: string | null; startsAt: Date; endsAt: Date | null; location: string | null }>;
}

export interface CalendarRepository {
  load(userId: string, range: CalendarRange): Promise<CalendarRecords>;
}

const inRange = (range: CalendarRange) => ({ gte: range.from, lt: range.to });
const overlaps = (range: CalendarRange) => ({
  OR: [
    { startsAt: inRange(range), endsAt: null },
    { startsAt: { lt: range.to }, endsAt: { gte: range.from } },
  ],
});

export const calendarRepository: CalendarRepository = {
  async load(userId, range) {
    const [classes, academicEvents, assignments, tasks, goals, meetings, personalEvents] = await Promise.all([
      prisma.scheduledClass.findMany({ where: { userId, startsAt: inRange(range) }, select: { id: true, source: true, courseId: true, courseCode: true, courseTitle: true, startsAt: true, endsAt: true, venue: true, slot: true } }),
      prisma.academicEvent.findMany({ where: { userId, ...overlaps(range) }, select: { id: true, source: true, title: true, description: true, startsAt: true, endsAt: true, allDay: true, kind: true, category: true } }),
      prisma.assignment.findMany({ where: { userId, dueAt: inRange(range) }, select: { id: true, source: true, title: true, description: true, dueAt: true, dueAllDay: true, status: true, courseId: true, course: { select: { code: true } } } }),
      prisma.task.findMany({ where: { userId, dueAt: inRange(range) }, select: { id: true, source: true, title: true, description: true, dueAt: true, dueAllDay: true, status: true, priority: true } }),
      prisma.goal.findMany({ where: { userId, goalDate: inRange(range) }, select: { id: true, source: true, title: true, description: true, goalDate: true, completedAt: true } }),
      prisma.meeting.findMany({ where: { userId, ...overlaps(range) }, select: { id: true, source: true, title: true, description: true, startsAt: true, endsAt: true, location: true } }),
      prisma.personalEvent.findMany({ where: { userId, ...overlaps(range) }, select: { id: true, source: true, title: true, description: true, startsAt: true, endsAt: true, location: true } }),
    ]);
    return { classes, academicEvents, assignments, tasks, goals, meetings, personalEvents };
  },
};

function source(value: CalendarItemSource): CalendarItemSource { return value === DataSource.VTOP ? "VTOP" : "USER"; }
function itemId(type: CalendarItemType, entityId: string) { return `${type}:${entityId}`; }

export function aggregateCalendarRecords(records: CalendarRecords): CalendarItem[] {
  const items: CalendarItem[] = [
    ...records.classes.map(record => ({ id: itemId("CLASS", record.id), entityId: record.id, source: source(record.source), type: "CLASS" as const, title: record.courseTitle, startsAt: record.startsAt, endsAt: record.endsAt, allDay: false, courseId: record.courseId ?? undefined, courseCode: record.courseCode, location: record.venue ?? record.slot ?? undefined, readOnly: record.source === "VTOP" })),
    ...records.academicEvents.map(record => ({ id: itemId("ACADEMIC_EVENT", record.id), entityId: record.id, source: source(record.source), type: "ACADEMIC_EVENT" as const, title: record.title, description: record.description ?? undefined, startsAt: record.startsAt, endsAt: record.endsAt ?? undefined, allDay: record.allDay, category: record.kind, location: record.category ?? undefined, readOnly: record.source === "VTOP" })),
    ...records.assignments.flatMap(record => record.dueAt ? [{ id: itemId("ASSIGNMENT", record.id), entityId: record.id, source: source(record.source), type: "ASSIGNMENT" as const, title: record.title, description: record.description ?? undefined, startsAt: record.dueAt, allDay: record.dueAllDay, courseId: record.courseId ?? undefined, courseCode: record.course?.code, status: record.status, readOnly: record.source === "VTOP" }] : []),
    ...records.tasks.flatMap(record => record.dueAt ? [{ id: itemId("TASK", record.id), entityId: record.id, source: source(record.source), type: "TASK" as const, title: record.title, description: record.description ?? undefined, startsAt: record.dueAt, allDay: record.dueAllDay, status: record.status, priority: record.priority, readOnly: record.source === "VTOP" }] : []),
    ...records.goals.map(record => ({ id: itemId("GOAL", record.id), entityId: record.id, source: source(record.source), type: "GOAL" as const, title: record.title, description: record.description ?? undefined, startsAt: record.goalDate, allDay: true, status: record.completedAt ? "COMPLETED" : "TODO", readOnly: record.source === "VTOP" })),
    ...records.meetings.map(record => ({ id: itemId("MEETING", record.id), entityId: record.id, source: source(record.source), type: "MEETING" as const, title: record.title, description: record.description ?? undefined, startsAt: record.startsAt, endsAt: record.endsAt ?? undefined, allDay: false, location: record.location ?? undefined, readOnly: record.source === "VTOP" })),
    ...records.personalEvents.map(record => ({ id: itemId("PERSONAL_EVENT", record.id), entityId: record.id, source: source(record.source), type: "PERSONAL_EVENT" as const, title: record.title, description: record.description ?? undefined, startsAt: record.startsAt, endsAt: record.endsAt ?? undefined, allDay: false, location: record.location ?? undefined, readOnly: record.source === "VTOP" })),
  ];
  const unique = [...new Map(items.map(item => [item.id, item])).values()];
  return unique.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime() || a.title.localeCompare(b.title));
}

export function getCalendarItemsWithRepository(userId: string, range: CalendarRange, repository: CalendarRepository) {
  return repository.load(userId, range).then(aggregateCalendarRecords);
}

const loadCalendarItems = (userId: string, fromIso: string, toIso: string) =>
  getCalendarItemsWithRepository(userId, { from: new Date(fromIso), to: new Date(toIso) }, calendarRepository);

const getCachedCalendarItems = cachedJson(
  "calendar-items-v2",
  [CACHE_TAGS.academic, CACHE_TAGS.calendar, CACHE_TAGS.userData],
  loadCalendarItems,
);

export function getCalendarItems(userId: string, range: CalendarRange) {
  return getCachedCalendarItems(userId, range.from.toISOString(), range.to.toISOString());
}

export async function getUpcomingCalendarItemsWithRepository(userId: string, from: Date, limit: number, repository: CalendarRepository) {
  const today = todayDateKey(from);
  const queryFrom = calendarRange("day", today).from;
  const items = await getCalendarItemsWithRepository(userId, { from: queryFrom, to: new Date(queryFrom.getTime() + 366 * 86_400_000) }, repository);
  return items.filter(item => item.allDay ? calendarItemDateKey(item) >= today : item.startsAt >= from).slice(0, Math.max(0, limit));
}

export function getUpcomingCalendarItems(userId: string, from = new Date(), limit = 8) {
  const today = todayDateKey(from);
  const queryFrom = calendarRange("day", today).from;
  return getCalendarItems(userId, { from: queryFrom, to: new Date(queryFrom.getTime() + 366 * 86_400_000) })
    .then(items => items.filter(item => item.allDay ? calendarItemDateKey(item) >= today : item.startsAt >= from).slice(0, Math.max(0, limit)));
}

export function getTodayCalendarItemsWithRepository(userId: string, now: Date, repository: CalendarRepository) {
  const range = calendarRange("day", todayDateKey(now));
  return getCalendarItemsWithRepository(userId, range, repository);
}

export function getTodayCalendarItems(userId: string, now = new Date()) {
  const range = calendarRange("day", todayDateKey(now));
  return getCalendarItems(userId, range);
}

function overlapsRange(item: CalendarItem, range: CalendarRange) {
  const end = item.endsAt ?? item.startsAt;
  return item.startsAt < range.to && end >= range.from;
}

export async function getCalendarPageItems(userId: string, range: CalendarRange, from = new Date(), limit = 7) {
  const today = todayDateKey(from);
  const upcomingFrom = calendarRange("day", today).from;
  const upcomingTo = new Date(upcomingFrom.getTime() + 366 * 86_400_000);
  const union = {
    from: new Date(Math.min(range.from.getTime(), upcomingFrom.getTime())),
    to: new Date(Math.max(range.to.getTime(), upcomingTo.getTime())),
  };
  const all = await getCalendarItems(userId, union);
  return {
    items: all.filter(item => overlapsRange(item, range)),
    upcoming: all.filter(item => item.allDay ? calendarItemDateKey(item) >= today : item.startsAt >= from).slice(0, Math.max(0, limit)),
  };
}

export async function getUpcomingAssignments(userId: string, from = new Date(), limit = 6) {
  return (await getUpcomingCalendarItems(userId, from, 100)).filter(item => item.type === "ASSIGNMENT").slice(0, limit);
}

export async function getTodayTasks(userId: string, now = new Date()) {
  return (await getTodayCalendarItems(userId, now)).filter(item => item.type === "TASK");
}

export async function getTodayGoals(userId: string, now = new Date()) {
  return (await getTodayCalendarItems(userId, now)).filter(item => item.type === "GOAL");
}

export function canEditCalendarItem(item: CalendarItem) {
  return item.source === "USER" && !item.readOnly && item.type !== "CLASS" && item.type !== "ACADEMIC_EVENT";
}

export function calendarItemDateKey(item: CalendarItem) {
  return indiaDateKey(item.startsAt, item.allDay);
}

const loadCalendarCourseOptions = (userId: string) =>
  prisma.course.findMany({ where: { userId }, select: { id: true, code: true, name: true }, orderBy: [{ code: "asc" }, { name: "asc" }] });

export const getCalendarCourseOptions = cachedJson(
  "calendar-course-options-v1",
  [CACHE_TAGS.academic],
  loadCalendarCourseOptions,
);
