"use server";

import { AssignmentStatus, TaskStatus } from "@prisma/client";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { parseAllDayDate, parseIndiaDateTime } from "@/lib/calendar/date-time";
import * as store from "@/services/user-data-service";
import { CACHE_TAGS, ownerCacheTag } from "@/lib/server-cache";

const typeSchema = z.enum(["TASK", "GOAL", "MEETING", "PERSONAL_EVENT", "ASSIGNMENT"]);
const idSchema = z.string().cuid();
const titleSchema = z.string().trim().min(1).max(200);
const optionalTextSchema = z.string().trim().max(1000);
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timeSchema = z.string().regex(/^\d{2}:\d{2}$/);

function field(formData: FormData, name: string) { return String(formData.get(name) ?? ""); }
function optionalText(formData: FormData, name: string) { return optionalTextSchema.parse(field(formData, name)) || undefined; }
function dateTime(formData: FormData, requiredTime = false) {
  const date = dateSchema.parse(field(formData, "date"));
  const year = Number(date.slice(0, 4));
  if (year < 2000 || year > 2100) throw new Error("Invalid date.");
  const rawTime = field(formData, "startTime");
  const time = rawTime ? timeSchema.parse(rawTime) : undefined;
  if (requiredTime && !time) throw new Error("A start time is required.");
  return { value: time ? parseIndiaDateTime(date, time) : parseAllDayDate(date), allDay: !time };
}
function optionalEnd(formData: FormData, startsAt: Date) {
  const raw = field(formData, "endTime");
  if (!raw) return undefined;
  const value = parseIndiaDateTime(dateSchema.parse(field(formData, "date")), timeSchema.parse(raw));
  if (value <= startsAt) throw new Error("End time must be after the start time.");
  return value;
}
function refreshCalendarViews(userId: string) {
  updateTag(ownerCacheTag(CACHE_TAGS.userData, userId));
  updateTag(ownerCacheTag(CACHE_TAGS.calendar, userId));
  revalidatePath("/calendar");
  revalidatePath("/tasks");
  revalidatePath("/assignments");
  revalidatePath("/");
}

export async function createCalendarItemAction(formData: FormData) {
  const user = await requireUser();
  const type = typeSchema.parse(field(formData, "type"));
  const title = titleSchema.parse(field(formData, "title"));
  const description = optionalText(formData, "description");
  const starts = dateTime(formData, type === "MEETING" || type === "PERSONAL_EVENT");
  if (type === "TASK") {
    const completed = field(formData, "completed") === "true";
    await store.createTask(user.id, { title, description, dueAt: starts.value, dueAllDay: starts.allDay, priority: z.coerce.number().int().min(0).max(3).parse(field(formData, "priority") || "0"), status: completed ? TaskStatus.COMPLETED : TaskStatus.TODO });
  } else if (type === "GOAL") {
    const completed = field(formData, "completed") === "true";
    await store.createGoal(user.id, { title, description, target: 1, goalDate: starts.value, completedAt: completed ? new Date() : undefined });
  } else if (type === "MEETING") {
    await store.createMeeting(user.id, { title, description, startsAt: starts.value, endsAt: optionalEnd(formData, starts.value), location: optionalText(formData, "location") });
  } else if (type === "PERSONAL_EVENT") {
    await store.createPersonalEvent(user.id, { title, description, startsAt: starts.value, endsAt: optionalEnd(formData, starts.value), location: optionalText(formData, "location") });
  } else {
    const completed = field(formData, "completed") === "true";
    await store.createUserAssignment(user.id, { title, description, dueAt: starts.value, dueAllDay: starts.allDay, courseId: idSchema.optional().parse(field(formData, "courseId") || undefined), status: completed ? AssignmentStatus.SUBMITTED : AssignmentStatus.UPCOMING, submittedAt: completed ? new Date() : undefined });
  }
  refreshCalendarViews(user.id);
}

export async function updateCalendarItemAction(formData: FormData) {
  const user = await requireUser();
  const type = typeSchema.parse(field(formData, "type"));
  const id = idSchema.parse(field(formData, "id"));
  const title = titleSchema.parse(field(formData, "title"));
  const description = optionalText(formData, "description") ?? null;
  const starts = dateTime(formData, type === "MEETING" || type === "PERSONAL_EVENT");
  if (type === "TASK") await store.updateTask(user.id, id, { title, description, dueAt: starts.value, dueAllDay: starts.allDay, priority: z.coerce.number().int().min(0).max(3).parse(field(formData, "priority") || "0") });
  else if (type === "GOAL") await store.updateGoal(user.id, id, { title, description, goalDate: starts.value });
  else if (type === "MEETING") await store.updateMeeting(user.id, id, { title, description, startsAt: starts.value, endsAt: optionalEnd(formData, starts.value) ?? null, location: optionalText(formData, "location") ?? null });
  else if (type === "PERSONAL_EVENT") await store.updatePersonalEvent(user.id, id, { title, description, startsAt: starts.value, endsAt: optionalEnd(formData, starts.value) ?? null, location: optionalText(formData, "location") ?? null });
  else await store.updateUserAssignment(user.id, id, { title, description, dueAt: starts.value, dueAllDay: starts.allDay, courseId: idSchema.optional().parse(field(formData, "courseId") || undefined) });
  refreshCalendarViews(user.id);
}

export async function deleteCalendarItemAction(formData: FormData) {
  const user = await requireUser();
  const type = typeSchema.parse(field(formData, "type"));
  const id = idSchema.parse(field(formData, "id"));
  if (type === "TASK") await store.deleteTask(user.id, id);
  else if (type === "GOAL") await store.deleteGoal(user.id, id);
  else if (type === "MEETING") await store.deleteMeeting(user.id, id);
  else if (type === "PERSONAL_EVENT") await store.deletePersonalEvent(user.id, id);
  else await store.deleteUserAssignment(user.id, id);
  refreshCalendarViews(user.id);
}

export async function toggleCalendarItemAction(formData: FormData) {
  const user = await requireUser();
  const type = z.enum(["TASK", "GOAL", "ASSIGNMENT"]).parse(field(formData, "type"));
  const id = idSchema.parse(field(formData, "id"));
  const completed = field(formData, "completed") === "true";
  if (type === "TASK") await store.updateTask(user.id, id, { status: completed ? TaskStatus.TODO : TaskStatus.COMPLETED });
  else if (type === "GOAL") await store.updateGoal(user.id, id, { progress: completed ? 0 : 1, completedAt: completed ? null : new Date() });
  else await store.updateUserAssignment(user.id, id, { status: completed ? AssignmentStatus.UPCOMING : AssignmentStatus.SUBMITTED, submittedAt: completed ? null : new Date() });
  refreshCalendarViews(user.id);
}
