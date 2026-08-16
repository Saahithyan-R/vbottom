import { z } from "zod";
import { VtopIntegrationError } from "../types";
import type { NormalizedAttendanceCourse, NormalizedAttendancePayload, NormalizedAttendanceRecord, NormalizedAttendanceStatus } from "./types";

const responseSchema = z.object({
  attRes: z.object({ semester: z.unknown().optional(), attendance: z.array(z.unknown()) }),
});

const courseSchema = z.object({
  courseCode: z.unknown().optional(),
  courseTitle: z.unknown().optional(),
  courseType: z.unknown().optional(),
  slotName: z.unknown().optional(),
  faculty: z.unknown().optional(),
  attendedClasses: z.unknown().optional(),
  totalClasses: z.unknown().optional(),
  attendancePercentage: z.unknown().optional(),
  classId: z.unknown().optional(),
  credits: z.unknown().optional(),
  slotVenue: z.unknown().optional(),
  category: z.unknown().optional(),
  viewLink: z.unknown().optional(),
});

const historySchema = z.object({ date: z.unknown().optional(), status: z.unknown().optional() });
const placeholders = new Set(["", "-", "--", "null", "undefined", "n/a", "na"]);
const monthNumbers: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

function text(value: unknown) {
  if (value === null || value === undefined) return undefined;
  const normalized = String(value).trim();
  return placeholders.has(normalized.toLowerCase()) ? undefined : normalized;
}

function numberValue(value: unknown) {
  const source = text(value);
  if (!source) return undefined;
  const normalized = source.replace(/[% ,]/g, "");
  if (!normalized) return undefined;
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(normalized)) throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
  return parsed;
}

function integerValue(value: unknown) {
  const parsed = numberValue(value);
  if (parsed === undefined || !Number.isSafeInteger(parsed)) throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
  return parsed;
}

function historyStatus(value: unknown): NormalizedAttendanceStatus | null {
  const normalized = text(value)?.toLowerCase().replace(/[ _-]/g, "");
  if (normalized === "present" || normalized === "p") return "PRESENT";
  if (normalized === "absent" || normalized === "a") return "ABSENT";
  if (normalized === "onduty" || normalized === "od") return "ON_DUTY";
  if (normalized === "cancelled" || normalized === "canceled") return "CANCELLED";
  return null;
}

function historyDate(value: unknown) {
  const normalized = text(value);
  if (!normalized) return null;
  let parts: RegExpMatchArray | null;
  if ((parts = normalized.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) {
    const date = new Date(Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])));
    return Number.isNaN(date.getTime()) || date.getUTCFullYear() !== Number(parts[1]) || date.getUTCMonth() !== Number(parts[2]) - 1 || date.getUTCDate() !== Number(parts[3]) ? null : date;
  }
  if ((parts = normalized.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/))) {
    const date = new Date(Date.UTC(Number(parts[3]), Number(parts[2]) - 1, Number(parts[1])));
    return Number.isNaN(date.getTime()) || date.getUTCFullYear() !== Number(parts[3]) || date.getUTCMonth() !== Number(parts[2]) - 1 || date.getUTCDate() !== Number(parts[1]) ? null : date;
  }
  if ((parts = normalized.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/))) {
    const month = monthNumbers[parts[2].toLowerCase()];
    if (month === undefined) return null;
    const date = new Date(Date.UTC(Number(parts[3]), month, Number(parts[1])));
    return Number.isNaN(date.getTime()) || date.getUTCFullYear() !== Number(parts[3]) || date.getUTCMonth() !== month || date.getUTCDate() !== Number(parts[1]) ? null : date;
  }
  return null;
}

function normalizeHistory(value: unknown): NormalizedAttendanceRecord[] {
  if (!Array.isArray(value)) return [];
  const occurrences = new Map<string, number>();
  const records: NormalizedAttendanceRecord[] = [];
  for (const raw of value) {
    const parsed = historySchema.safeParse(raw);
    if (!parsed.success) throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
    const date = historyDate(parsed.data.date);
    const status = historyStatus(parsed.data.status);
    if (!date || !status) throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
    const day = date.toISOString().slice(0, 10);
    const base = `${day}:${status}`;
    const occurrence = (occurrences.get(base) ?? 0) + 1;
    occurrences.set(base, occurrence);
    records.push({ externalId: `${base}:${occurrence}`, date, status });
  }
  return records;
}

function semesterName(value: unknown) {
  const direct = text(value);
  if (direct && typeof value !== "object") return direct;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return text(record.semesterName) ?? text(record.description) ?? text(record.name);
  }
  return undefined;
}

export function normalizeAttendanceResponse(raw: unknown, sessionSemesterId?: string): NormalizedAttendancePayload {
  const response = responseSchema.safeParse(raw);
  if (!response.success) throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
  const name = semesterName(response.data.attRes.semester) ?? "Current VTOP semester";
  const semesterObject = response.data.attRes.semester && typeof response.data.attRes.semester === "object" ? response.data.attRes.semester as Record<string, unknown> : null;
  const semesterId = text(sessionSemesterId) ?? text(semesterObject?.semesterId) ?? text(semesterObject?.id) ?? name;
  const courses: NormalizedAttendanceCourse[] = [];

  for (const rawCourse of response.data.attRes.attendance) {
    const parsed = courseSchema.safeParse(rawCourse);
    if (!parsed.success) continue;
    const courseCode = text(parsed.data.courseCode);
    const courseTitle = text(parsed.data.courseTitle);
    if (!courseCode || !courseTitle) continue;
    const courseType = text(parsed.data.courseType);
    const slotName = text(parsed.data.slotName);
    const classId = text(parsed.data.classId);
    const attendedClasses = integerValue(parsed.data.attendedClasses);
    const totalClasses = integerValue(parsed.data.totalClasses);
    if (attendedClasses > totalClasses) throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
    const providerPercentage = numberValue(parsed.data.attendancePercentage);
    if (providerPercentage !== undefined && providerPercentage > 100) throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
    const attendancePercentage = totalClasses > 0 ? Math.min(100, Math.max(0, Number(((attendedClasses / totalClasses) * 100).toFixed(2)))) : Math.min(100, providerPercentage ?? 0);
    courses.push({
      externalId: classId ?? [courseCode, courseType ?? "", slotName ?? ""].join(":"),
      courseCode,
      courseTitle,
      courseType,
      slotName,
      faculty: text(parsed.data.faculty),
      attendedClasses,
      totalClasses,
      attendancePercentage,
      providerPercentage,
      credits: numberValue(parsed.data.credits),
      venue: text(parsed.data.slotVenue),
      category: text(parsed.data.category),
      records: normalizeHistory(parsed.data.viewLink),
    });
  }
  return { semesterId, semesterName: name, courses };
}
