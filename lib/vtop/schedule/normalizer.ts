import { createHash } from "node:crypto";
import { z } from "zod";
import { VtopIntegrationError } from "../types";
import type { NormalizedScheduleEntry, NormalizedSchedulePayload } from "./types";

// Provider-neutral contract consumed by direct and test schedule providers.
const responseSchema = z.object({
  scheduleRes: z.object({
    semester: z.unknown().optional(),
    schedule: z.array(z.unknown()),
  }).strict(),
}).strict();

const entrySchema = z.object({
  classId: z.unknown().optional(),
  courseId: z.unknown().optional(),
  courseCode: z.unknown().optional(),
  courseTitle: z.unknown().optional(),
  date: z.unknown().optional(),
  startTime: z.unknown().optional(),
  endTime: z.unknown().optional(),
  slotName: z.unknown().optional(),
  venue: z.unknown().optional(),
  faculty: z.unknown().optional(),
  courseType: z.unknown().optional(),
}).strict();

const placeholders = new Set(["", "-", "--", "null", "undefined", "n/a", "na"]);

function text(value: unknown) {
  if (value === null || value === undefined) return undefined;
  const normalized = String(value).trim();
  return placeholders.has(normalized.toLowerCase()) ? undefined : normalized;
}

function dateParts(value: unknown) {
  const normalized = text(value);
  if (!normalized) return null;
  let year: number;
  let month: number;
  let day: number;
  const iso = normalized.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const local = normalized.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (iso) [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (local) [year, month, day] = [Number(local[3]), Number(local[2]), Number(local[1])];
  else return null;
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return null;
  return { year, month, day, iso: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` };
}

function normalizedTime(value: unknown) {
  const normalized = text(value)?.toUpperCase();
  if (!normalized) return null;
  const twelveHour = normalized.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/);
  const twentyFourHour = normalized.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!twelveHour && !twentyFourHour) return null;
  let hour = Number((twelveHour ?? twentyFourHour)![1]);
  const minute = Number((twelveHour ?? twentyFourHour)![2]);
  if (minute > 59) return null;
  if (twelveHour) {
    if (hour < 1 || hour > 12) return null;
    hour = hour % 12 + (twelveHour[3] === "PM" ? 12 : 0);
  } else if (hour > 23) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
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

function identityKey(providerId: string | undefined, values: string[]) {
  if (providerId) return `provider:${providerId}`;
  return `natural:${createHash("sha256").update(values.join("\u001f")).digest("hex")}`;
}

function unexpected(): never {
  throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
}

export function normalizeScheduleResponse(raw: unknown, sessionSemesterId?: string): NormalizedSchedulePayload {
  const response = responseSchema.safeParse(raw);
  if (!response.success) unexpected();
  const semester = response.data.scheduleRes.semester;
  const semesterRecord = semester && typeof semester === "object" ? semester as Record<string, unknown> : null;
  const name = semesterName(semester) ?? "Current VTOP semester";
  const semesterId = text(sessionSemesterId) ?? text(semesterRecord?.semesterId) ?? text(semesterRecord?.id) ?? name;
  const entries: NormalizedScheduleEntry[] = [];

  for (const rawEntry of response.data.scheduleRes.schedule) {
    const parsed = entrySchema.safeParse(rawEntry);
    if (!parsed.success) unexpected();
    const courseCode = text(parsed.data.courseCode);
    const courseTitle = text(parsed.data.courseTitle);
    const date = dateParts(parsed.data.date);
    const startTime = normalizedTime(parsed.data.startTime);
    const endTime = normalizedTime(parsed.data.endTime);
    if (!courseCode || !courseTitle || !date || !startTime || !endTime) unexpected();
    const startsAt = new Date(`${date.iso}T${startTime}:00+05:30`);
    const endsAt = new Date(`${date.iso}T${endTime}:00+05:30`);
    if (endsAt <= startsAt) unexpected();
    const providerId = text(parsed.data.classId);
    const slot = text(parsed.data.slotName);
    const venue = text(parsed.data.venue);
    entries.push({
      providerId,
      identityKey: identityKey(providerId, [date.iso, startTime, endTime, courseCode, slot ?? "", venue ?? ""]),
      courseExternalId: text(parsed.data.courseId),
      courseCode,
      courseTitle,
      date: date.iso,
      startsAt,
      endsAt,
      slot,
      venue,
      faculty: text(parsed.data.faculty),
      courseType: text(parsed.data.courseType),
    });
  }

  return { semesterId, semesterName: name, entries };
}
