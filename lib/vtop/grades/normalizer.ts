import { createHash } from "node:crypto";
import { z } from "zod";
import { VtopIntegrationError } from "../types";
import type { NormalizedAcademicSummary, NormalizedCourseGrade, NormalizedGradesPayload, NormalizedSemesterResult } from "./types";

// Interim provider-neutral contract based on the observed marksRes envelope.
// It remains mock-only until a reviewed provider contract is available.
const summarySchema = z.object({
  creditsRequired: z.unknown().optional(),
  creditsEarned: z.unknown().optional(),
  cgpa: z.unknown().optional(),
}).strict();

const courseSchema = z.object({
  semesterId: z.unknown().optional(),
  semesterName: z.unknown().optional(),
  courseId: z.unknown().optional(),
  externalId: z.unknown().optional(),
  courseCode: z.unknown().optional(),
  courseTitle: z.unknown().optional(),
  credits: z.unknown().optional(),
  grade: z.unknown().optional(),
  gradePoint: z.unknown().optional(),
}).strict();

const semesterSchema = z.object({
  semesterId: z.unknown().optional(),
  semesterName: z.unknown().optional(),
  academicPeriod: z.unknown().optional(),
  sgpa: z.unknown().optional(),
  cgpa: z.unknown().optional(),
  creditsEarned: z.unknown().optional(),
  creditsRequired: z.unknown().optional(),
  courses: z.array(z.unknown()).optional(),
}).strict();

const responseSchema = z.object({
  marksRes: z.object({
    courses: z.array(z.unknown()),
    cgpa: summarySchema.optional(),
    semesters: z.array(z.unknown()).optional(),
  }).strict(),
}).strict();

const placeholders = new Set(["", "-", "--", "null", "undefined", "n/a", "na"]);

function unexpected(): never {
  throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
}

function text(value: unknown) {
  if (value === null || value === undefined) return undefined;
  const normalized = String(value).trim();
  return placeholders.has(normalized.toLowerCase()) ? undefined : normalized;
}

function numeric(value: unknown, maximum: number) {
  if (value === null || value === undefined || text(value) === undefined) return undefined;
  const normalized = text(value)!.replace(/,/g, "");
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(normalized)) unexpected();
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > maximum) unexpected();
  return parsed;
}

function identityKey(externalId: string | undefined, values: string[]) {
  if (externalId) return `provider:${externalId}`;
  return `natural:${createHash("sha256").update(values.join("\u001f").toUpperCase()).digest("hex")}`;
}

function normalizeCourse(raw: unknown, parentSemesterId?: string): { semesterId: string; semesterName?: string; grade: NormalizedCourseGrade } {
  const parsed = courseSchema.safeParse(raw);
  if (!parsed.success) unexpected();
  const semesterId = text(parsed.data.semesterId) ?? parentSemesterId;
  const courseCode = text(parsed.data.courseCode);
  const courseTitle = text(parsed.data.courseTitle);
  if (!semesterId || !courseCode || !courseTitle) unexpected();
  const externalId = text(parsed.data.externalId);
  const courseExternalId = text(parsed.data.courseId);
  return {
    semesterId,
    semesterName: text(parsed.data.semesterName),
    grade: {
      externalId,
      identityKey: identityKey(externalId, [courseExternalId ?? "", courseCode, courseTitle]),
      courseExternalId,
      courseCode,
      courseTitle,
      credits: numeric(parsed.data.credits, 100),
      grade: text(parsed.data.grade),
      gradePoint: numeric(parsed.data.gradePoint, 10),
    },
  };
}

export function normalizeGradesResponse(raw: unknown): NormalizedGradesPayload {
  const response = responseSchema.safeParse(raw);
  if (!response.success) unexpected();
  const marks = response.data.marksRes;
  const summary: NormalizedAcademicSummary = marks.cgpa ? {
    creditsRequired: numeric(marks.cgpa.creditsRequired, 10_000),
    creditsEarned: numeric(marks.cgpa.creditsEarned, 10_000),
    cgpa: numeric(marks.cgpa.cgpa, 10),
  } : {};
  const semesters = new Map<string, NormalizedSemesterResult>();

  for (const rawSemester of marks.semesters ?? []) {
    const parsed = semesterSchema.safeParse(rawSemester);
    if (!parsed.success) unexpected();
    const externalId = text(parsed.data.semesterId);
    if (!externalId || semesters.has(externalId)) unexpected();
    const semester: NormalizedSemesterResult = {
      externalId,
      name: text(parsed.data.semesterName) ?? externalId,
      academicPeriod: text(parsed.data.academicPeriod),
      sgpa: numeric(parsed.data.sgpa, 10),
      cgpa: numeric(parsed.data.cgpa, 10),
      creditsEarned: numeric(parsed.data.creditsEarned, 10_000),
      creditsRequired: numeric(parsed.data.creditsRequired, 10_000),
      grades: [],
    };
    const gradeKeys = new Set<string>();
    for (const rawCourse of parsed.data.courses ?? []) {
      const normalized = normalizeCourse(rawCourse, externalId).grade;
      if (gradeKeys.has(normalized.identityKey)) unexpected();
      gradeKeys.add(normalized.identityKey);
      semester.grades.push(normalized);
    }
    semesters.set(externalId, semester);
  }

  for (const rawCourse of marks.courses) {
    const normalized = normalizeCourse(rawCourse);
    const semester = semesters.get(normalized.semesterId) ?? {
      externalId: normalized.semesterId,
      name: normalized.semesterName ?? normalized.semesterId,
      grades: [],
    };
    if (semester.grades.some(grade => grade.identityKey === normalized.grade.identityKey)) unexpected();
    semester.grades.push(normalized.grade);
    semesters.set(normalized.semesterId, semester);
  }

  return { summary, semesters: [...semesters.values()] };
}
