"use server";

import { AssignmentStatus, TaskStatus } from "@prisma/client";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { parseAllDayDate, parseIndiaDateTimeInput } from "@/lib/calendar/date-time";
import * as store from "@/services/user-data-service";
import { CACHE_TAGS, ownerCacheTag } from "@/lib/server-cache";

const text = z.string().trim().min(1).max(200);
const optionalText = z.string().trim().max(1000).optional();
const idSchema = z.string().cuid();
const optionalWebUrl = z.union([
  z.literal(""),
  z.string().trim().max(500).url().refine((value) => value.startsWith("https://") || value.startsWith("http://")),
]);

function validDate(value: FormDataEntryValue | null, required = false) {
  if (!value) {
    if (required) throw new Error("A date and time is required.");
    return undefined;
  }
  const raw = String(value);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? parseAllDayDate(raw) : parseIndiaDateTimeInput(raw);
  if (Number.isNaN(date.getTime()) || date.getUTCFullYear() < 2000 || date.getUTCFullYear() > 2100) throw new Error("Invalid date and time.");
  return date;
}

function field(formData: FormData, name: string) { return String(formData.get(name) ?? ""); }
function cleanOptional(value: string) { return optionalText.parse(value) || undefined; }
function invalidateUserData(userId: string) {
  updateTag(ownerCacheTag(CACHE_TAGS.userData, userId));
  updateTag(ownerCacheTag(CACHE_TAGS.calendar, userId));
}

export async function createTaskAction(formData: FormData) {
  const user = await requireUser();
  await store.createTask(user.id, { title: text.parse(field(formData, "title")), description: cleanOptional(field(formData, "description")), dueAt: validDate(formData.get("dueAt")) });
  invalidateUserData(user.id);
  revalidatePath("/tasks"); revalidatePath("/");
  revalidatePath("/calendar");
}
export async function toggleTaskAction(formData: FormData) {
  const user = await requireUser();
  const id = idSchema.parse(field(formData, "id"));
  const completed = field(formData, "completed") === "true";
  await store.updateTask(user.id, id, { status: completed ? TaskStatus.TODO : TaskStatus.COMPLETED });
  invalidateUserData(user.id);
  revalidatePath("/tasks"); revalidatePath("/");
  revalidatePath("/calendar");
}
export async function deleteTaskAction(formData: FormData) {
  const user = await requireUser(); await store.deleteTask(user.id, idSchema.parse(field(formData, "id"))); invalidateUserData(user.id); revalidatePath("/tasks"); revalidatePath("/"); revalidatePath("/calendar");
}

export async function createGoalAction(formData: FormData) {
  const user = await requireUser();
  await store.createGoal(user.id, { title: text.parse(field(formData, "title")), target: z.coerce.number().int().min(1).max(10000).parse(field(formData, "target")), goalDate: validDate(formData.get("goalDate"), true)! });
  invalidateUserData(user.id);
  revalidatePath("/tasks"); revalidatePath("/");
  revalidatePath("/calendar");
}
export async function advanceGoalAction(formData: FormData) {
  const user = await requireUser();
  const id = idSchema.parse(field(formData, "id"));
  const progress = z.coerce.number().int().min(0).parse(field(formData, "progress"));
  const target = z.coerce.number().int().min(1).parse(field(formData, "target"));
  const next = Math.min(progress + 1, target);
  await store.updateGoal(user.id, id, { progress: next, completedAt: next >= target ? new Date() : null });
  invalidateUserData(user.id);
  revalidatePath("/tasks"); revalidatePath("/");
  revalidatePath("/calendar");
}
export async function deleteGoalAction(formData: FormData) {
  const user = await requireUser(); await store.deleteGoal(user.id, idSchema.parse(field(formData, "id"))); invalidateUserData(user.id); revalidatePath("/tasks"); revalidatePath("/"); revalidatePath("/calendar");
}

export async function createEventAction(formData: FormData) {
  const user = await requireUser();
  await store.createPersonalEvent(user.id, { title: text.parse(field(formData, "title")), startsAt: validDate(formData.get("startsAt"), true)!, location: cleanOptional(field(formData, "location")) });
  invalidateUserData(user.id);
  revalidatePath("/calendar"); revalidatePath("/");
}
export async function deleteEventAction(formData: FormData) {
  const user = await requireUser(); await store.deletePersonalEvent(user.id, idSchema.parse(field(formData, "id"))); invalidateUserData(user.id); revalidatePath("/calendar"); revalidatePath("/");
}
export async function updateEventAction(formData: FormData) {
  const user = await requireUser();
  await store.updatePersonalEvent(user.id, idSchema.parse(field(formData, "id")), { title: text.parse(field(formData, "title")), startsAt: validDate(formData.get("startsAt"), true)!, location: cleanOptional(field(formData, "location")) ?? null });
  invalidateUserData(user.id);
  revalidatePath("/calendar"); revalidatePath("/");
}
export async function createMeetingAction(formData: FormData) {
  const user = await requireUser();
  await store.createMeeting(user.id, { title: text.parse(field(formData, "title")), startsAt: validDate(formData.get("startsAt"), true)!, location: cleanOptional(field(formData, "location")), meetingUrl: optionalWebUrl.parse(field(formData, "meetingUrl")) || undefined });
  invalidateUserData(user.id);
  revalidatePath("/calendar"); revalidatePath("/");
}
export async function deleteMeetingAction(formData: FormData) {
  const user = await requireUser(); await store.deleteMeeting(user.id, idSchema.parse(field(formData, "id"))); invalidateUserData(user.id); revalidatePath("/calendar"); revalidatePath("/");
}
export async function updateMeetingAction(formData: FormData) {
  const user = await requireUser();
  await store.updateMeeting(user.id, idSchema.parse(field(formData, "id")), { title: text.parse(field(formData, "title")), startsAt: validDate(formData.get("startsAt"), true)!, location: cleanOptional(field(formData, "location")) ?? null, meetingUrl: optionalWebUrl.parse(field(formData, "meetingUrl")) || null });
  invalidateUserData(user.id);
  revalidatePath("/calendar"); revalidatePath("/");
}

export async function createAssignmentAction(formData: FormData) {
  const user = await requireUser();
  await store.createUserAssignment(user.id, { title: text.parse(field(formData, "title")), description: cleanOptional(field(formData, "description")), dueAt: validDate(formData.get("dueAt")), courseId: cleanOptional(field(formData, "courseId")) });
  invalidateUserData(user.id);
  revalidatePath("/assignments"); revalidatePath("/");
  revalidatePath("/calendar");
}
export async function toggleAssignmentAction(formData: FormData) {
  const user = await requireUser();
  const submitted = field(formData, "submitted") === "true";
  await store.updateUserAssignment(user.id, idSchema.parse(field(formData, "id")), { status: submitted ? AssignmentStatus.UPCOMING : AssignmentStatus.SUBMITTED, submittedAt: submitted ? null : new Date() });
  invalidateUserData(user.id);
  revalidatePath("/assignments"); revalidatePath("/");
  revalidatePath("/calendar");
}
export async function updateAssignmentAction(formData: FormData) {
  const user = await requireUser();
  await store.updateUserAssignment(user.id, idSchema.parse(field(formData, "id")), { title: text.parse(field(formData, "title")), description: cleanOptional(field(formData, "description")) ?? null, dueAt: validDate(formData.get("dueAt")) ?? null, courseId: cleanOptional(field(formData, "courseId")) ?? null });
  invalidateUserData(user.id);
  revalidatePath("/assignments"); revalidatePath("/");
  revalidatePath("/calendar");
}
export async function deleteAssignmentAction(formData: FormData) {
  const user = await requireUser(); await store.deleteUserAssignment(user.id, idSchema.parse(field(formData, "id"))); invalidateUserData(user.id); revalidatePath("/assignments"); revalidatePath("/"); revalidatePath("/calendar");
}
