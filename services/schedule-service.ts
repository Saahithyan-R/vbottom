import "server-only";
import { DataSource } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createVtopProvider } from "@/lib/vtop/providers/vtop";
import { syncScheduleWithDependencies } from "@/lib/vtop/schedule/sync";
import type { ScheduleRepository } from "@/lib/vtop/schedule/types";
import { requireVtopSessionForUser, withVtopSessionExpiryHandling } from "@/lib/vtop/service";
import { cachedJson, CACHE_TAGS } from "@/lib/server-cache";

function semesterParts(name: string) {
  const term = name.match(/\b(fall|winter|summer)\b/i)?.[1] ?? "VTOP";
  const year = Number(name.match(/\b(20\d{2})\b/)?.[1] ?? new Date().getFullYear());
  return { term: term[0].toUpperCase() + term.slice(1).toLowerCase(), year };
}

export const scheduleRepository: ScheduleRepository = {
  async save(userId, payload) {
    await prisma.$transaction(async tx => {
      const syncedAt = new Date();
      const { term, year } = semesterParts(payload.semesterName);
      const existingSemester = await tx.semester.findFirst({
        where: { userId, source: DataSource.VTOP, OR: [{ externalId: payload.semesterId }, { term, year }] },
      });
      const semester = existingSemester
        ? await tx.semester.update({ where: { id: existingSemester.id }, data: { externalId: payload.semesterId, name: payload.semesterName, term, year, source: DataSource.VTOP } })
        : await tx.semester.create({ data: { userId, externalId: payload.semesterId, name: payload.semesterName, term, year, source: DataSource.VTOP } });

      let courses = await tx.course.findMany({ where: { userId, semesterId: semester.id, source: DataSource.VTOP } });
      const knownExternalIds = new Set(courses.flatMap(course => course.externalId ? [course.externalId] : []));
      const knownCodes = new Set(courses.map(course => course.code));
      const missing = new Map<string, (typeof payload.entries)[number]>();
      for (const entry of payload.entries) {
        const known = entry.courseExternalId ? knownExternalIds.has(entry.courseExternalId) : knownCodes.has(entry.courseCode);
        if (!known) missing.set(entry.courseExternalId ?? entry.courseCode, entry);
      }
      if (missing.size) {
        await tx.course.createMany({ data: [...missing.values()].map(entry => ({
          userId,
          semesterId: semester.id,
          externalId: entry.courseExternalId,
          code: entry.courseCode,
          name: entry.courseTitle,
          courseType: entry.courseType,
          facultyName: entry.faculty,
          credits: 0,
          source: DataSource.VTOP,
        })) });
        courses = await tx.course.findMany({ where: { userId, semesterId: semester.id, source: DataSource.VTOP } });
      }
      const byExternalId = new Map(courses.flatMap(course => course.externalId ? [[course.externalId, course.id] as const] : []));
      const byCode = new Map(courses.map(course => [course.code, course.id]));
      await tx.scheduledClass.deleteMany({ where: { userId, semesterId: semester.id, source: DataSource.VTOP } });
      if (payload.entries.length) {
        await tx.scheduledClass.createMany({ data: payload.entries.map(entry => ({
          userId,
          semesterId: semester.id,
          courseId: (entry.courseExternalId ? byExternalId.get(entry.courseExternalId) : undefined) ?? byCode.get(entry.courseCode),
          providerId: entry.providerId,
          identityKey: entry.identityKey,
          courseCode: entry.courseCode,
          courseTitle: entry.courseTitle,
          startsAt: entry.startsAt,
          endsAt: entry.endsAt,
          slot: entry.slot,
          venue: entry.venue,
          facultyName: entry.faculty,
          courseType: entry.courseType,
          source: DataSource.VTOP,
          syncedAt,
        })) });
      }
    }, { maxWait: 10_000, timeout: 60_000 });
  },
};

export function syncSchedule(userId: string) {
  return withVtopSessionExpiryHandling(userId, () => syncScheduleWithDependencies(userId, {
    loadSession: requireVtopSessionForUser,
    client: createVtopProvider(),
    repository: scheduleRepository,
  }));
}

export interface StoredScheduledClass {
  id: string;
  courseId?: string;
  code: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  slot?: string;
  venue?: string;
  faculty?: string;
  courseType?: string;
}

export interface ScheduleRange {
  from: Date;
  to: Date;
  courseId?: string;
}

async function loadStoredSchedule(userId: string, fromIso: string, toIso: string, courseId?: string): Promise<{ entries: StoredScheduledClass[]; lastSyncedAt: Date | null }> {
  const range = { from: new Date(fromIso), to: new Date(toIso), courseId };
  const [records, sync] = await Promise.all([
    prisma.scheduledClass.findMany({
      where: { userId, source: DataSource.VTOP, startsAt: { gte: range.from, lt: range.to }, ...(range.courseId ? { courseId: range.courseId } : {}) },
      orderBy: [{ startsAt: "asc" }, { courseCode: "asc" }],
    }),
    prisma.scheduledClass.aggregate({ where: { userId, source: DataSource.VTOP }, _max: { syncedAt: true } }),
  ]);
  return {
    entries: records.map(record => ({
      id: record.id,
      courseId: record.courseId ?? undefined,
      code: record.courseCode,
      title: record.courseTitle,
      startsAt: record.startsAt,
      endsAt: record.endsAt,
      slot: record.slot ?? undefined,
      venue: record.venue ?? undefined,
      faculty: record.facultyName ?? undefined,
      courseType: record.courseType ?? undefined,
    })),
    lastSyncedAt: sync._max.syncedAt,
  };
}

const getCachedStoredSchedule = cachedJson(
  "stored-schedule-v1",
  [CACHE_TAGS.academic, CACHE_TAGS.calendar],
  loadStoredSchedule,
);

export function getStoredSchedule(userId: string, range: ScheduleRange) {
  return getCachedStoredSchedule(userId, range.from.toISOString(), range.to.toISOString(), range.courseId);
}

export function countScheduledClasses(userId: string, courseId: string, from: Date, to: Date) {
  return prisma.scheduledClass.count({ where: { userId, courseId, source: DataSource.VTOP, startsAt: { gte: from, lt: to } } });
}
