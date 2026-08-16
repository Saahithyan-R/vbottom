import "server-only";
import { AssignmentStatus, DataSource, EventType, TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { cachedJson, CACHE_TAGS } from "@/lib/server-cache";

const loadTasks = (userId: string) =>
  prisma.task.findMany({ where: { userId }, orderBy: [{ status: "asc" }, { dueAt: "asc" }, { createdAt: "desc" }] });
export const listTasks = cachedJson("user-tasks-v1", [CACHE_TAGS.userData, CACHE_TAGS.calendar], loadTasks);
export function createTask(userId: string, data: { title: string; description?: string; dueAt?: Date; dueAllDay?: boolean; priority?: number; status?: TaskStatus }) {
  return prisma.task.create({ data: { ...data, userId, source: DataSource.USER } });
}
export function updateTask(userId: string, id: string, data: { title?: string; description?: string | null; dueAt?: Date | null; dueAllDay?: boolean; priority?: number; status?: TaskStatus }) {
  return prisma.task.updateMany({ where: { id, userId, source: DataSource.USER }, data });
}
export function deleteTask(userId: string, id: string) {
  return prisma.task.deleteMany({ where: { id, userId, source: DataSource.USER } });
}

const loadGoals = (userId: string) =>
  prisma.goal.findMany({ where: { userId }, orderBy: [{ completedAt: "asc" }, { goalDate: "asc" }] });
export const listGoals = cachedJson("user-goals-v1", [CACHE_TAGS.userData, CACHE_TAGS.calendar], loadGoals);
export function createGoal(userId: string, data: { title: string; description?: string; target: number; goalDate: Date; completedAt?: Date }) {
  return prisma.goal.create({ data: { ...data, userId, source: DataSource.USER } });
}
export function updateGoal(userId: string, id: string, data: { title?: string; description?: string | null; target?: number; progress?: number; goalDate?: Date; completedAt?: Date | null }) {
  return prisma.goal.updateMany({ where: { id, userId, source: DataSource.USER }, data });
}
export function deleteGoal(userId: string, id: string) {
  return prisma.goal.deleteMany({ where: { id, userId, source: DataSource.USER } });
}

const loadPersonalEvents = (userId: string) =>
  prisma.personalEvent.findMany({ where: { userId }, orderBy: { startsAt: "asc" } });
export const listPersonalEvents = cachedJson("personal-events-v1", [CACHE_TAGS.userData, CACHE_TAGS.calendar], loadPersonalEvents);
export function createPersonalEvent(userId: string, data: { title: string; description?: string; startsAt: Date; endsAt?: Date; location?: string }) {
  return prisma.personalEvent.create({ data: { ...data, userId, type: EventType.PERSONAL, source: DataSource.USER } });
}
export function updatePersonalEvent(userId: string, id: string, data: { title?: string; description?: string | null; startsAt?: Date; endsAt?: Date | null; location?: string | null }) {
  return prisma.personalEvent.updateMany({ where: { id, userId, source: DataSource.USER }, data });
}
export function deletePersonalEvent(userId: string, id: string) {
  return prisma.personalEvent.deleteMany({ where: { id, userId, source: DataSource.USER } });
}

const loadMeetings = (userId: string) =>
  prisma.meeting.findMany({ where: { userId }, orderBy: { startsAt: "asc" } });
export const listMeetings = cachedJson("meetings-v1", [CACHE_TAGS.userData, CACHE_TAGS.calendar], loadMeetings);
export function createMeeting(userId: string, data: { title: string; description?: string; startsAt: Date; endsAt?: Date; location?: string; meetingUrl?: string; attendees?: string[] }) {
  return prisma.meeting.create({ data: { ...data, attendees: data.attendees ?? [], userId, source: DataSource.USER } });
}
export function updateMeeting(userId: string, id: string, data: { title?: string; description?: string | null; startsAt?: Date; endsAt?: Date | null; location?: string | null; meetingUrl?: string | null; attendees?: string[] }) {
  return prisma.meeting.updateMany({ where: { id, userId, source: DataSource.USER }, data });
}
export function deleteMeeting(userId: string, id: string) {
  return prisma.meeting.deleteMany({ where: { id, userId, source: DataSource.USER } });
}

const loadUserAssignments = (userId: string) =>
  prisma.assignment.findMany({ where: { userId, source: DataSource.USER }, include: { course: { select: { code: true, name: true } } }, orderBy: { dueAt: "asc" } });
export const listUserAssignments = cachedJson("user-assignments-v1", [CACHE_TAGS.userData, CACHE_TAGS.calendar], loadUserAssignments);
export async function createUserAssignment(userId: string, data: { title: string; description?: string; dueAt?: Date; dueAllDay?: boolean; courseId?: string; status?: AssignmentStatus; submittedAt?: Date }) {
  const course = data.courseId ? await prisma.course.findFirst({ where: { id: data.courseId, userId }, select: { id: true } }) : null;
  return prisma.assignment.create({ data: { ...data, courseId: course?.id, userId, source: DataSource.USER, status: data.status ?? AssignmentStatus.UPCOMING } });
}
export async function updateUserAssignment(userId: string, id: string, data: { title?: string; description?: string | null; dueAt?: Date | null; dueAllDay?: boolean; courseId?: string | null; status?: AssignmentStatus; submittedAt?: Date | null }) {
  const { courseId, ...rest } = data;
  const course = courseId ? await prisma.course.findFirst({ where: { id: courseId, userId }, select: { id: true } }) : null;
  return prisma.assignment.updateMany({ where: { id, userId, source: DataSource.USER }, data: { ...rest, ...(courseId !== undefined ? { courseId: course?.id ?? null } : {}) } });
}
export function deleteUserAssignment(userId: string, id: string) {
  return prisma.assignment.deleteMany({ where: { id, userId, source: DataSource.USER } });
}
