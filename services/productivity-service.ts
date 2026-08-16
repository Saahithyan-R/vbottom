import "server-only";
import type { EventItem, GoalItem, TaskItem } from "@/lib/types";
import { listGoals, listMeetings, listTasks } from "@/services/user-data-service";
import { prisma } from "@/lib/prisma";
import { cachedJson, CACHE_TAGS } from "@/lib/server-cache";

function eventDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Kolkata" }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return { date: `${values.year}-${values.month}-${values.day}`, day: values.day, month: date.toLocaleString("en-IN", { month: "short", timeZone: "Asia/Kolkata" }).toUpperCase() };
}

function eventTime(date: Date, allDay = false) {
  return allDay ? "All day" : date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

export async function getTasks(userId: string): Promise<TaskItem[]> {
  const tasks = await listTasks(userId);
  return tasks.map(task => ({ id: task.id, title: task.title, category: "Personal", time: task.dueAt?.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }), completed: task.status === "COMPLETED" }));
}

export async function getGoals(userId: string): Promise<GoalItem[]> {
  const goals = await listGoals(userId);
  return goals.map(goal => ({ id: goal.id, title: goal.title, progress: Math.round((goal.progress / goal.target) * 100), target: `${goal.progress} of ${goal.target} complete` }));
}

async function loadEvents(userId: string): Promise<EventItem[]> {
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  const [events, meetings, academicEvents] = await Promise.all([
    prisma.personalEvent.findMany({ where: { userId, startsAt: { gte: from } }, select: { id: true, title: true, startsAt: true, location: true }, orderBy: { startsAt: "asc" }, take: 6 }),
    prisma.meeting.findMany({ where: { userId, startsAt: { gte: from } }, select: { id: true, title: true, startsAt: true, location: true }, orderBy: { startsAt: "asc" }, take: 6 }),
    prisma.academicEvent.findMany({ where: { userId, startsAt: { gte: from } }, select: { id: true, title: true, startsAt: true, allDay: true, category: true }, orderBy: { startsAt: "asc" }, take: 6 }),
  ]);
  const personal: EventItem[] = events.map(event => ({ id: event.id, title: event.title, ...eventDateParts(event.startsAt), time: eventTime(event.startsAt), location: event.location ?? "No location", type: "personal" }));
  const meetingItems: EventItem[] = meetings.map(meeting => ({ id: meeting.id, title: meeting.title, ...eventDateParts(meeting.startsAt), time: eventTime(meeting.startsAt), location: meeting.location ?? "No location", type: "meeting" }));
  const university: EventItem[] = academicEvents.map(event => ({ id: event.id, title: event.title, ...eventDateParts(event.startsAt), time: eventTime(event.startsAt, event.allDay), location: event.category ?? "University", type: "university" }));
  return [...personal, ...meetingItems, ...university].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
}

export const getEvents = cachedJson(
  "dashboard-events-v2",
  [CACHE_TAGS.academic, CACHE_TAGS.calendar, CACHE_TAGS.userData],
  loadEvents,
);

export async function getMeetings(userId: string) {
  return listMeetings(userId);
}
