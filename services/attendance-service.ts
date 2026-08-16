import "server-only";
import { AttendanceStatus, DataSource } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createVtopProvider } from "@/lib/vtop/providers/vtop";
import { syncAttendanceWithDependencies } from "@/lib/vtop/attendance/sync";
import type { AttendanceRepository, NormalizedAttendanceStatus } from "@/lib/vtop/attendance/types";
import { requireVtopSessionForUser, withVtopSessionExpiryHandling } from "@/lib/vtop/service";
import { cachedJson, CACHE_TAGS } from "@/lib/server-cache";

const statusMap: Record<NormalizedAttendanceStatus, AttendanceStatus> = {
  PRESENT: AttendanceStatus.PRESENT,
  ABSENT: AttendanceStatus.ABSENT,
  ON_DUTY: AttendanceStatus.ON_DUTY,
  CANCELLED: AttendanceStatus.CANCELLED,
};

function semesterParts(name: string) {
  const term = name.match(/\b(fall|winter|summer)\b/i)?.[1] ?? "VTOP";
  const year = Number(name.match(/\b(20\d{2})\b/)?.[1] ?? new Date().getFullYear());
  return { term: term[0].toUpperCase() + term.slice(1).toLowerCase(), year };
}

export const attendanceRepository: AttendanceRepository = {
  async save(userId, payload) {
    await prisma.$transaction(async tx => {
      const { term, year } = semesterParts(payload.semesterName);
      const existingSemester = await tx.semester.findFirst({ where: { userId, OR: [{ externalId: payload.semesterId }, { term, year }] } });
      const semester = existingSemester
        ? await tx.semester.update({ where: { id: existingSemester.id }, data: { externalId: payload.semesterId, name: payload.semesterName, term, year, source: DataSource.VTOP } })
        : await tx.semester.create({ data: { userId, externalId: payload.semesterId, name: payload.semesterName, term, year, source: DataSource.VTOP } });

      const syncedCourseKeys: string[] = [];
      const attendanceIds: string[] = [];
      const historyRows: Array<{ attendanceId: string; externalId: string; classDate: Date; status: AttendanceStatus; source: DataSource }> = [];
      for (const item of payload.courses) {
        syncedCourseKeys.push(item.externalId);
        const courseData = { code: item.courseCode, name: item.courseTitle, courseType: item.courseType, category: item.category, ...(item.credits !== undefined ? { credits: item.credits } : {}), facultyName: item.faculty, slot: item.slotName, venue: item.venue, source: DataSource.VTOP };
        const course = await tx.course.upsert({
          where: { userId_semesterId_externalId: { userId, semesterId: semester.id, externalId: item.externalId } },
          create: { ...courseData, credits: item.credits ?? 0, userId, semesterId: semester.id, externalId: item.externalId },
          update: courseData,
        });
        const attendance = await tx.attendance.upsert({ where: { courseId: course.id }, create: { courseId: course.id, attended: item.attendedClasses, total: item.totalClasses, source: DataSource.VTOP, syncedAt: new Date() }, update: { attended: item.attendedClasses, total: item.totalClasses, source: DataSource.VTOP, syncedAt: new Date() } });
        attendanceIds.push(attendance.id);
        historyRows.push(...item.records.map(record => ({
          attendanceId: attendance.id,
          externalId: record.externalId,
          classDate: record.date,
          status: statusMap[record.status],
          source: DataSource.VTOP,
        })));
      }

      if (attendanceIds.length) await tx.attendanceRecord.deleteMany({ where: { attendanceId: { in: attendanceIds }, source: DataSource.VTOP } });
      if (historyRows.length) await tx.attendanceRecord.createMany({ data: historyRows });

      const staleCourses = await tx.course.findMany({ where: { userId, semesterId: semester.id, source: DataSource.VTOP, externalId: syncedCourseKeys.length ? { notIn: syncedCourseKeys } : { not: null } }, select: { id: true } });
      if (staleCourses.length) await tx.attendance.deleteMany({ where: { courseId: { in: staleCourses.map(course => course.id) } } });
    }, { maxWait: 10_000, timeout: 60_000 });
  },
};

export function syncAttendance(userId: string) {
  return withVtopSessionExpiryHandling(userId, () => syncAttendanceWithDependencies(userId, { loadSession: requireVtopSessionForUser, client: createVtopProvider(), repository: attendanceRepository }));
}

export interface StoredAttendanceCourse {
  id: string;
  code: string;
  title: string;
  courseType?: string;
  category?: string;
  faculty?: string;
  slot?: string;
  venue?: string;
  credits: number;
  attended: number;
  total: number;
  percentage: number;
  syncedAt?: Date;
  records: { id: string; date: Date; status: NormalizedAttendanceStatus }[];
}

async function loadStoredAttendance(userId: string): Promise<{ courses: StoredAttendanceCourse[]; lastSyncedAt: Date | null }> {
  const records = await prisma.course.findMany({
    where: { userId, source: DataSource.VTOP, attendance: { isNot: null } },
    include: { attendance: { include: { records: { orderBy: { classDate: "desc" } } } } },
    orderBy: { code: "asc" },
  });
  const courses = records.flatMap(course => {
    if (!course.attendance) return [];
    const percentage = course.attendance.total > 0 ? Number(((course.attendance.attended / course.attendance.total) * 100).toFixed(2)) : 0;
    return [{ id: course.id, code: course.code, title: course.name, courseType: course.courseType ?? undefined, category: course.category ?? undefined, faculty: course.facultyName ?? undefined, slot: course.slot ?? undefined, venue: course.venue ?? undefined, credits: Number(course.credits), attended: course.attendance.attended, total: course.attendance.total, percentage, syncedAt: course.attendance.syncedAt ?? undefined, records: course.attendance.records.map(record => ({ id: record.id, date: record.classDate, status: record.status as NormalizedAttendanceStatus })) }];
  });
  const lastSyncedAt = courses.reduce<Date | null>((latest, course) => !course.syncedAt ? latest : !latest || course.syncedAt > latest ? course.syncedAt : latest, null);
  return { courses, lastSyncedAt };
}

export const getStoredAttendance = cachedJson(
  "stored-attendance-v1",
  [CACHE_TAGS.academic],
  loadStoredAttendance,
);
