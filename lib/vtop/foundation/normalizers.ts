import { createHash } from "node:crypto";
import { z } from "zod";
import { VtopIntegrationError } from "../types";
import type { NormalizedAcademicEventKind, NormalizedAcademicEventsPayload, NormalizedAssignment, NormalizedAssignmentsPayload, NormalizedSemesterRef, NormalizedStaffPayload } from "./types";

const placeholders = new Set(["", "-", "--", "null", "undefined", "n/a", "na"]);
const semesterSchema = z.object({ semesterId: z.unknown().optional(), semesterName: z.unknown().optional(), name: z.unknown().optional() }).strict();
const assignmentSchema = z.object({ externalId: z.unknown().optional(), courseId: z.unknown().optional(), courseCode: z.unknown().optional(), courseTitle: z.unknown().optional(), title: z.unknown().optional(), description: z.unknown().optional(), dueAt: z.unknown().optional(), status: z.unknown().optional() }).strict();
const eventSchema = z.object({ externalId: z.unknown().optional(), title: z.unknown().optional(), description: z.unknown().optional(), startsAt: z.unknown().optional(), endsAt: z.unknown().optional(), eventType: z.unknown().optional(), category: z.unknown().optional() }).strict();
const staffCourseSchema = z.object({ semesterId: z.unknown().optional(), courseId: z.unknown().optional(), courseCode: z.unknown().optional(), courseTitle: z.unknown().optional() }).strict();
const staffSchema = z.object({ externalId: z.unknown().optional(), name: z.unknown().optional(), email: z.unknown().optional(), department: z.unknown().optional(), designation: z.unknown().optional(), courses: z.array(z.unknown()).nullish() }).strict();
const assignmentsResponseSchema = z.object({ assignmentsRes: z.object({ semester: z.unknown().optional(), assignments: z.array(z.unknown()) }).strict() }).strict();
const eventsResponseSchema = z.object({ calendarRes: z.object({ semester: z.unknown().optional(), events: z.array(z.unknown()) }).strict() }).strict();
const staffResponseSchema = z.object({ staffRes: z.object({ semester: z.unknown().optional(), staff: z.array(z.unknown()) }).strict() }).strict();

function unexpected(): never { throw new VtopIntegrationError("UNEXPECTED_RESPONSE"); }
function text(value: unknown) { if (value === null || value === undefined) return undefined; const result = String(value).trim(); return placeholders.has(result.toLowerCase()) ? undefined : result; }
function key(externalId: string | undefined, values: string[]) { return externalId ? `provider:${externalId}` : `natural:${createHash("sha256").update(values.join("\u001f")).digest("hex")}`; }
function semesterRef(raw: unknown, fallbackId?: string): NormalizedSemesterRef {
  if (typeof raw === "string") { const value = text(raw); if (value) return { externalId: fallbackId ?? value, name: value }; }
  if (raw && typeof raw === "object") { const parsed = semesterSchema.safeParse(raw); if (!parsed.success) unexpected(); const externalId = text(parsed.data.semesterId) ?? fallbackId; const name = text(parsed.data.semesterName) ?? text(parsed.data.name) ?? externalId; if (externalId && name) return { externalId, name }; }
  if (fallbackId) return { externalId: fallbackId, name: fallbackId };
  unexpected();
}
function dateTime(raw: unknown, dateOnlyEnd = false) {
  const value = text(raw); if (!value) return undefined;
  const localDate = value.match(/^(\d{4})-(\d{2})-(\d{2})$/) ?? value.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
  if (localDate) {
    const iso = value.match(/^\d{4}/) ? value : `${localDate[3]}-${localDate[2]}-${localDate[1]}`;
    const probe = new Date(`${iso}T00:00:00Z`); if (Number.isNaN(probe.getTime()) || probe.toISOString().slice(0, 10) !== iso) unexpected();
    // Date-only values are calendar dates, not instants in the provider's
    // timezone. Store them on a UTC date anchor and retain allDay explicitly.
    return { value: new Date(`${iso}T${dateOnlyEnd ? "23:59:59.999" : "00:00:00.000"}Z`), allDay: true };
  }
  const isoLike = value.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?$/);
  if (!isoLike) unexpected();
  const withZone = /(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value}+05:30`;
  const parsed = new Date(withZone); if (Number.isNaN(parsed.getTime())) unexpected();
  return { value: parsed, allDay: false };
}
function assignmentStatus(raw: unknown): NormalizedAssignment["status"] {
  const value = text(raw)?.toLowerCase().replace(/[ _-]/g, "");
  if (!value || value === "upcoming" || value === "pending") return "UPCOMING";
  if (value === "submitted" || value === "completed") return "SUBMITTED";
  if (value === "graded") return "GRADED";
  if (value === "overdue") return "OVERDUE";
  unexpected();
}
function eventKind(raw: unknown): NormalizedAcademicEventKind {
  const value = text(raw)?.toLowerCase().replace(/[ _-]/g, "");
  if (value === "cat1") return "CAT_1"; if (value === "cat2") return "CAT_2"; if (value === "fat") return "FAT";
  if (value === "holiday") return "HOLIDAY"; if (value === "universityevent") return "UNIVERSITY_EVENT"; if (value === "academicdeadline") return "ACADEMIC_DEADLINE";
  return "OTHER";
}

export function normalizeAssignmentsResponse(raw: unknown, sessionSemesterId?: string): NormalizedAssignmentsPayload {
  const response = assignmentsResponseSchema.safeParse(raw); if (!response.success) unexpected();
  const semester = semesterRef(response.data.assignmentsRes.semester, sessionSemesterId); const assignments: NormalizedAssignment[] = [];
  for (const rawItem of response.data.assignmentsRes.assignments) {
    const parsed = assignmentSchema.safeParse(rawItem); if (!parsed.success) unexpected(); const title = text(parsed.data.title); if (!title) unexpected();
    const externalId = text(parsed.data.externalId); const due = dateTime(parsed.data.dueAt, true); const courseCode = text(parsed.data.courseCode); const courseTitle = text(parsed.data.courseTitle);
    assignments.push({ externalId, identityKey: key(externalId, [title, due?.value.toISOString() ?? "", courseCode ?? ""]), courseExternalId: text(parsed.data.courseId), courseCode, courseTitle, title, description: text(parsed.data.description), dueAt: due?.value, dueAllDay: due?.allDay ?? false, status: assignmentStatus(parsed.data.status) });
  }
  return { semester, assignments };
}

export function normalizeAcademicEventsResponse(raw: unknown, sessionSemesterId?: string): NormalizedAcademicEventsPayload {
  const response = eventsResponseSchema.safeParse(raw); if (!response.success) unexpected();
  const semester = semesterRef(response.data.calendarRes.semester, sessionSemesterId); const events = [];
  for (const rawItem of response.data.calendarRes.events) {
    const parsed = eventSchema.safeParse(rawItem); if (!parsed.success) unexpected(); const title = text(parsed.data.title); const start = dateTime(parsed.data.startsAt); if (!title || !start) unexpected();
    const end = dateTime(parsed.data.endsAt, true); if (end && end.value < start.value) unexpected(); const externalId = text(parsed.data.externalId); const category = text(parsed.data.category); const kind = eventKind(parsed.data.eventType);
    events.push({ externalId, identityKey: key(externalId, [title, start.value.toISOString(), end?.value.toISOString() ?? "", kind]), title, description: text(parsed.data.description), startsAt: start.value, endsAt: end?.value, allDay: start.allDay, kind, category });
  }
  return { semester, events };
}

export function normalizeStaffResponse(raw: unknown, sessionSemesterId?: string): NormalizedStaffPayload {
  const response = staffResponseSchema.safeParse(raw); if (!response.success) unexpected();
  const semester = semesterRef(response.data.staffRes.semester, sessionSemesterId); const staff = [];
  for (const rawItem of response.data.staffRes.staff) {
    const parsed = staffSchema.safeParse(rawItem); if (!parsed.success) unexpected(); const name = text(parsed.data.name); if (!name) unexpected();
    const email = text(parsed.data.email); if (email && !z.string().email().safeParse(email).success) unexpected(); const externalId = text(parsed.data.externalId); const courses = [];
    for (const rawCourse of parsed.data.courses ?? []) { const association = staffCourseSchema.safeParse(rawCourse); if (!association.success) unexpected(); const semesterExternalId = text(association.data.semesterId) ?? semester.externalId; const courseExternalId = text(association.data.courseId); const courseCode = text(association.data.courseCode); const courseTitle = text(association.data.courseTitle); if (!courseExternalId && !courseCode && !courseTitle) unexpected(); courses.push({ identityKey: key(courseExternalId, [courseCode ?? "", courseTitle ?? ""]), semesterExternalId, courseExternalId, courseCode, courseTitle }); }
    if (!courses.length) courses.push({ identityKey: "unassigned", semesterExternalId: semester.externalId });
    staff.push({ externalId, identityKey: key(externalId, [name, email ?? ""]), name, email, department: text(parsed.data.department), designation: text(parsed.data.designation), courses });
  }
  return { semester, staff };
}
