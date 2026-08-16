import "server-only";
import { AcademicEventKind, DataSource, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createVtopProvider } from "@/lib/vtop/providers/vtop";
import { syncAcademicEventsWithDependencies, syncStaffWithDependencies } from "@/lib/vtop/foundation/sync";
import type { AcademicEventsRepository, NormalizedSemesterRef, StaffRepository } from "@/lib/vtop/foundation/types";
import { requireVtopSessionForUser, withVtopSessionExpiryHandling } from "@/lib/vtop/service";
import { cachedJson, CACHE_TAGS } from "@/lib/server-cache";

function semesterParts(name: string, externalId: string) {
  const match = name.match(/\b(fall|winter|summer)\b/i)?.[1];
  const term = match ? match[0].toUpperCase() + match.slice(1).toLowerCase() : name || externalId;
  const year = Number(name.match(/\b(20\d{2})\b/)?.[1] ?? new Date().getFullYear());
  return { term, year };
}

async function providerSemester(tx: Prisma.TransactionClient, userId: string, ref: NormalizedSemesterRef) {
  const { term, year } = semesterParts(ref.name, ref.externalId);
  const existing = await tx.semester.findFirst({
    where: { userId, source: DataSource.VTOP, OR: [{ externalId: ref.externalId }, { term, year }] },
  });
  return existing
    ? tx.semester.update({ where: { id: existing.id }, data: { externalId: ref.externalId, name: ref.name, term, year, source: DataSource.VTOP } })
    : tx.semester.create({ data: { userId, externalId: ref.externalId, name: ref.name, term, year, source: DataSource.VTOP } });
}

export const academicEventsRepository: AcademicEventsRepository = {
  async save(userId, payload) {
    await prisma.$transaction(async tx => {
      const semester = await providerSemester(tx, userId, payload.semester);
      const syncedAt = new Date();
      await tx.academicEvent.deleteMany({ where: { userId, semesterId: semester.id, source: DataSource.VTOP } });
      if (payload.events.length) {
        await tx.academicEvent.createMany({
          data: payload.events.map(event => ({
            userId,
            semesterId: semester.id,
            identityKey: event.identityKey,
            externalId: event.externalId,
            title: event.title,
            description: event.description ?? null,
            startsAt: event.startsAt,
            endsAt: event.endsAt ?? null,
            allDay: event.allDay,
            kind: AcademicEventKind[event.kind],
            category: event.category ?? null,
            source: DataSource.VTOP,
            syncedAt,
          })),
        });
      }
    }, { maxWait: 10_000, timeout: 60_000 });
  },
};

export const staffRepository: StaffRepository = {
  async save(userId, payload) {
    await prisma.$transaction(async tx => {
      const baseSemester = await providerSemester(tx, userId, payload.semester);
      const syncedAt = new Date();
      const currentStaffIds: string[] = [];
      for (const person of payload.staff) {
        const staff = await tx.staff.upsert({
          where: { userId_identityKey: { userId, identityKey: person.identityKey } },
          create: { userId, externalId: person.externalId, identityKey: person.identityKey, name: person.name, email: person.email, department: person.department, designation: person.designation, source: DataSource.VTOP, syncedAt },
          update: { externalId: person.externalId ?? null, name: person.name, email: person.email ?? null, department: person.department ?? null, designation: person.designation ?? null, source: DataSource.VTOP, syncedAt },
        });
        currentStaffIds.push(staff.id);
        const groups = new Map<string, string[]>();
        for (const association of person.courses) {
          const semester = association.semesterExternalId === payload.semester.externalId
            ? baseSemester
            : await providerSemester(tx, userId, { externalId: association.semesterExternalId, name: association.semesterExternalId });
          let course = association.courseExternalId
            ? await tx.course.findFirst({ where: { userId, semesterId: semester.id, source: DataSource.VTOP, externalId: association.courseExternalId } })
            : association.courseCode && association.courseTitle
              ? await tx.course.findFirst({ where: { userId, semesterId: semester.id, source: DataSource.VTOP, code: association.courseCode, name: association.courseTitle } })
              : null;
          if (!course && association.courseCode && association.courseTitle) {
            course = await tx.course.create({ data: { userId, semesterId: semester.id, externalId: association.courseExternalId, code: association.courseCode, name: association.courseTitle, credits: 0, source: DataSource.VTOP } });
          }
          const data = { courseId: course?.id, courseCode: association.courseCode, courseTitle: association.courseTitle, source: DataSource.VTOP, syncedAt };
          await tx.staffCourse.upsert({
            where: { userId_staffId_semesterId_identityKey: { userId, staffId: staff.id, semesterId: semester.id, identityKey: association.identityKey } },
            create: { ...data, userId, staffId: staff.id, semesterId: semester.id, identityKey: association.identityKey },
            update: data,
          });
          groups.set(semester.id, [...(groups.get(semester.id) ?? []), association.identityKey]);
        }
        for (const [semesterId, keys] of groups) {
          await tx.staffCourse.deleteMany({ where: { userId, staffId: staff.id, semesterId, source: DataSource.VTOP, identityKey: { notIn: keys } } });
        }
      }
      await tx.staffCourse.deleteMany({ where: { userId, semesterId: baseSemester.id, source: DataSource.VTOP, ...(currentStaffIds.length ? { staffId: { notIn: currentStaffIds } } : {}) } });
      await tx.staff.deleteMany({ where: { userId, source: DataSource.VTOP, courses: { none: {} } } });
    }, { maxWait: 10_000, timeout: 60_000 });
  },
};

function providerDependencies() { return { loadSession: requireVtopSessionForUser, client: createVtopProvider() }; }
export function syncAcademicEvents(userId: string) { return withVtopSessionExpiryHandling(userId, () => syncAcademicEventsWithDependencies(userId, { ...providerDependencies(), repository: academicEventsRepository })); }
export function syncStaff(userId: string) { return withVtopSessionExpiryHandling(userId, () => syncStaffWithDependencies(userId, { ...providerDependencies(), repository: staffRepository })); }

export async function getAcademicEvents(userId: string) {
  const [items, sync] = await Promise.all([
    prisma.academicEvent.findMany({ where: { userId, source: DataSource.VTOP }, include: { semester: true }, orderBy: { startsAt: "asc" } }),
    prisma.academicEvent.aggregate({ where: { userId, source: DataSource.VTOP }, _max: { syncedAt: true } }),
  ]);
  return { items, lastSyncedAt: sync._max.syncedAt };
}

async function loadAcademicCalendarLastSyncedAt(userId: string) {
  const sync = await prisma.academicEvent.aggregate({ where: { userId, source: DataSource.VTOP }, _max: { syncedAt: true } });
  return sync._max.syncedAt;
}

export const getAcademicCalendarLastSyncedAt = cachedJson(
  "academic-calendar-sync-time-v1",
  [CACHE_TAGS.academic, CACHE_TAGS.calendar],
  loadAcademicCalendarLastSyncedAt,
);

export async function getAcademicMilestones(userId: string, semesterId: string) {
  const semester = await prisma.semester.findFirst({ where: { userId, source: DataSource.VTOP, OR: [{ id: semesterId }, { externalId: semesterId }] }, select: { id: true } });
  if (!semester) return { cat1: null, cat2: null, fat: null };
  const items = await prisma.academicEvent.findMany({ where: { userId, semesterId: semester.id, source: DataSource.VTOP, kind: { in: [AcademicEventKind.CAT_1, AcademicEventKind.CAT_2, AcademicEventKind.FAT] } }, orderBy: { startsAt: "asc" } });
  return { cat1: items.find(item => item.kind === AcademicEventKind.CAT_1) ?? null, cat2: items.find(item => item.kind === AcademicEventKind.CAT_2) ?? null, fat: items.find(item => item.kind === AcademicEventKind.FAT) ?? null };
}

async function loadStaffDirectory(userId: string, semesterId?: string) {
  const semester = semesterId ? await prisma.semester.findFirst({ where: { userId, source: DataSource.VTOP, OR: [{ id: semesterId }, { externalId: semesterId }] }, select: { id: true } }) : null;
  const [items, sync, semesters] = await Promise.all([
    prisma.staff.findMany({ where: { userId, source: DataSource.VTOP, ...(semesterId ? { courses: { some: { userId, semesterId: semester?.id ?? "missing" } } } : {}) }, include: { courses: { where: { userId, ...(semester ? { semesterId: semester.id } : {}) }, include: { semester: true, course: true } } }, orderBy: { name: "asc" } }),
    prisma.staff.aggregate({ where: { userId, source: DataSource.VTOP }, _max: { syncedAt: true } }),
    prisma.semester.findMany({ where: { userId, source: DataSource.VTOP, staffCourses: { some: { userId } } }, orderBy: [{ year: "desc" }, { term: "asc" }] }),
  ]);
  return { items, semesters, lastSyncedAt: sync._max.syncedAt };
}

export const getStaffDirectory = cachedJson(
  "staff-directory-v1",
  [CACHE_TAGS.academic],
  loadStaffDirectory,
);
