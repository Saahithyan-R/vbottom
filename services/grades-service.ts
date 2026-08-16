import "server-only";
import { DataSource } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createVtopProvider } from "@/lib/vtop/providers/vtop";
import { syncGradesWithDependencies } from "@/lib/vtop/grades/sync";
import type { GradesRepository } from "@/lib/vtop/grades/types";
import { requireVtopSessionForUser, withVtopSessionExpiryHandling } from "@/lib/vtop/service";
import { cachedJson, CACHE_TAGS } from "@/lib/server-cache";

function semesterParts(name: string, academicPeriod: string | undefined, externalId: string) {
  const termMatch = name.match(/\b(fall|winter|summer)\b/i)?.[1];
  const term = termMatch ? termMatch[0].toUpperCase() + termMatch.slice(1).toLowerCase() : name || externalId;
  const year = Number(`${academicPeriod ?? ""} ${name}`.match(/\b(20\d{2})\b/)?.[1] ?? new Date().getFullYear());
  return { term, year };
}

export const gradesRepository: GradesRepository = {
  async save(userId, payload) {
    const hasSummary = payload.summary.cgpa !== undefined || payload.summary.creditsEarned !== undefined || payload.summary.creditsRequired !== undefined;
    if (!hasSummary && payload.semesters.length === 0) return;
    await prisma.$transaction(async tx => {
      const syncedAt = new Date();
      if (hasSummary) {
        await tx.academicSummary.upsert({
          where: { userId },
          create: { userId, creditsRequired: payload.summary.creditsRequired, creditsEarned: payload.summary.creditsEarned, cgpa: payload.summary.cgpa, source: DataSource.VTOP, syncedAt },
          update: { creditsRequired: payload.summary.creditsRequired ?? null, creditsEarned: payload.summary.creditsEarned ?? null, cgpa: payload.summary.cgpa ?? null, source: DataSource.VTOP, syncedAt },
        });
      }

      for (const result of payload.semesters) {
        const { term, year } = semesterParts(result.name, result.academicPeriod, result.externalId);
        const existingSemester = await tx.semester.findFirst({ where: { userId, source: DataSource.VTOP, OR: [{ externalId: result.externalId }, { term, year }] } });
        const semesterData = {
          externalId: result.externalId,
          name: result.name,
          term,
          year,
          academicPeriod: result.academicPeriod,
          sgpa: result.sgpa ?? null,
          cgpa: result.cgpa ?? null,
          creditsEarned: result.creditsEarned ?? null,
          creditsRequired: result.creditsRequired ?? null,
          source: DataSource.VTOP,
          syncedAt,
        };
        const semester = existingSemester
          ? await tx.semester.update({ where: { id: existingSemester.id }, data: semesterData })
          : await tx.semester.create({ data: { ...semesterData, userId } });

        const currentKeys: string[] = [];
        for (const item of result.grades) {
          currentKeys.push(item.identityKey);
          let course = item.courseExternalId
            ? await tx.course.findFirst({ where: { userId, semesterId: semester.id, source: DataSource.VTOP, externalId: item.courseExternalId } })
            : await tx.course.findFirst({ where: { userId, semesterId: semester.id, source: DataSource.VTOP, code: item.courseCode, name: item.courseTitle } });
          const courseData = { code: item.courseCode, name: item.courseTitle, ...(item.credits !== undefined ? { credits: item.credits } : {}), source: DataSource.VTOP };
          course = course
            ? await tx.course.update({ where: { id: course.id }, data: courseData })
            : await tx.course.create({ data: { ...courseData, userId, semesterId: semester.id, externalId: item.courseExternalId, credits: item.credits ?? 0 } });

          const gradeData = {
            courseId: course.id,
            externalId: item.externalId,
            courseCode: item.courseCode,
            courseTitle: item.courseTitle,
            title: "Final grade",
            grade: item.grade ?? null,
            credits: item.credits ?? null,
            gradePoint: item.gradePoint ?? null,
            source: DataSource.VTOP,
            syncedAt,
          };
          await tx.grade.upsert({
            where: { userId_semesterId_identityKey: { userId, semesterId: semester.id, identityKey: item.identityKey } },
            create: { ...gradeData, userId, semesterId: semester.id, identityKey: item.identityKey },
            update: gradeData,
          });
        }

        await tx.grade.deleteMany({
          where: {
            userId,
            semesterId: semester.id,
            source: DataSource.VTOP,
            ...(currentKeys.length ? { identityKey: { notIn: currentKeys } } : {}),
          },
        });
      }
    }, { maxWait: 10_000, timeout: 120_000 });
  },
};

export function syncGrades(userId: string) {
  return withVtopSessionExpiryHandling(userId, () => syncGradesWithDependencies(userId, { loadSession: requireVtopSessionForUser, client: createVtopProvider(), repository: gradesRepository }));
}

export interface StoredAcademicSummary {
  cgpa?: number;
  creditsEarned?: number;
  creditsRequired?: number;
  lastSyncedAt: Date | null;
}

export interface StoredSemesterResult {
  id: string;
  externalId?: string;
  name: string;
  academicPeriod?: string;
  sgpa?: number;
  cgpa?: number;
  creditsEarned?: number;
  creditsRequired?: number;
  courseCount: number;
  courseCredits: number;
  grades: {
    id: string;
    courseCode: string;
    courseTitle: string;
    credits?: number;
    grade?: string;
    gradePoint?: number;
  }[];
}

async function loadAcademicResults(userId: string): Promise<{ summary: StoredAcademicSummary; semesters: StoredSemesterResult[] }> {
  const [summary, semesters] = await Promise.all([
    prisma.academicSummary.findUnique({ where: { userId } }),
    prisma.semester.findMany({
      where: {
        userId,
        source: DataSource.VTOP,
        OR: [
          { grades: { some: { userId, source: DataSource.VTOP } } },
          { sgpa: { not: null } },
          { cgpa: { not: null } },
          { creditsEarned: { not: null } },
          { creditsRequired: { not: null } },
        ],
      },
      include: { grades: { where: { userId, source: DataSource.VTOP }, orderBy: { courseCode: "asc" } } },
      orderBy: [{ year: "desc" }, { term: "desc" }],
    }),
  ]);
  return {
    summary: {
      cgpa: summary?.cgpa === null || summary?.cgpa === undefined ? undefined : Number(summary.cgpa),
      creditsEarned: summary?.creditsEarned === null || summary?.creditsEarned === undefined ? undefined : Number(summary.creditsEarned),
      creditsRequired: summary?.creditsRequired === null || summary?.creditsRequired === undefined ? undefined : Number(summary.creditsRequired),
      lastSyncedAt: summary?.syncedAt ?? null,
    },
    semesters: semesters.map(semester => {
      const grades = semester.grades.map(grade => ({
        id: grade.id,
        courseCode: grade.courseCode,
        courseTitle: grade.courseTitle,
        credits: grade.credits === null ? undefined : Number(grade.credits),
        grade: grade.grade ?? undefined,
        gradePoint: grade.gradePoint === null ? undefined : Number(grade.gradePoint),
      }));
      return {
        id: semester.id,
        externalId: semester.externalId ?? undefined,
        name: semester.name,
        academicPeriod: semester.academicPeriod ?? undefined,
        sgpa: semester.sgpa === null ? undefined : Number(semester.sgpa),
        cgpa: semester.cgpa === null ? undefined : Number(semester.cgpa),
        creditsEarned: semester.creditsEarned === null ? undefined : Number(semester.creditsEarned),
        creditsRequired: semester.creditsRequired === null ? undefined : Number(semester.creditsRequired),
        courseCount: grades.length,
        courseCredits: grades.reduce((total, grade) => total + (grade.credits ?? 0), 0),
        grades,
      };
    }),
  };
}

export const getAcademicResults = cachedJson(
  "academic-results-v1",
  [CACHE_TAGS.academic],
  loadAcademicResults,
);

export async function getAcademicSummary(userId: string): Promise<StoredAcademicSummary> {
  return (await getAcademicResults(userId)).summary;
}
