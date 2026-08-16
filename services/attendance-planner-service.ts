import "server-only";
import { AcademicEventKind, DataSource } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { calculateAttendanceScenario, calculateMaximumSkips, DEFAULT_ATTENDANCE_PLANNER_CONFIG, attendancePercentage, attendanceStatus, classesBeforeMilestone, milestoneBoundary } from "@/lib/attendance-planner/calculations";
import type { AttendancePlannerConfig, PlannerScheduledClass } from "@/lib/attendance-planner/types";
import { calendarRange, todayDateKey } from "@/lib/calendar/date-time";
import { cachedJson, CACHE_TAGS } from "@/lib/server-cache";

type MilestoneKind = "CAT_1" | "CAT_2" | "FAT";

export interface PlannerRepositoryData {
  courses: Array<{ id: string; semesterId: string; code: string; title: string; courseType?: string; slot?: string; venue?: string; attended: number; total: number; syncedAt?: Date }>;
  classes: Array<{ id: string; courseId: string; startsAt: Date; endsAt: Date; venue?: string; slot?: string; syncedAt: Date }>;
  milestones: Array<{ id: string; semesterId: string; kind: MilestoneKind; title: string; startsAt: Date; allDay: boolean; syncedAt: Date }>;
}

export interface AttendancePlannerRepository {
  load(userId: string, now: Date): Promise<PlannerRepositoryData>;
}

async function loadPlannerRepositoryData(userId: string, dateKey: string): Promise<PlannerRepositoryData> {
    const now = calendarRange("day", dateKey).from;
    const horizon = new Date(now.getTime() + 210 * 86_400_000);
    const [courseRows, classRows, milestoneRows] = await Promise.all([
      prisma.course.findMany({ where: { userId, source: DataSource.VTOP, attendance: { isNot: null } }, select: { id: true, semesterId: true, code: true, name: true, courseType: true, slot: true, venue: true, attendance: { select: { attended: true, total: true, syncedAt: true } } }, orderBy: [{ code: "asc" }, { courseType: "asc" }] }),
      prisma.scheduledClass.findMany({ where: { userId, source: DataSource.VTOP, courseId: { not: null }, startsAt: { gte: now, lt: horizon } }, select: { id: true, courseId: true, startsAt: true, endsAt: true, venue: true, slot: true, syncedAt: true }, orderBy: { startsAt: "asc" } }),
      prisma.academicEvent.findMany({ where: { userId, source: DataSource.VTOP, kind: { in: [AcademicEventKind.CAT_1, AcademicEventKind.CAT_2, AcademicEventKind.FAT] } }, select: { id: true, semesterId: true, kind: true, title: true, startsAt: true, allDay: true, syncedAt: true }, orderBy: { startsAt: "asc" } }),
    ]);
    return {
      courses: courseRows.flatMap(row => row.attendance ? [{ id: row.id, semesterId: row.semesterId, code: row.code, title: row.name, courseType: row.courseType ?? undefined, slot: row.slot ?? undefined, venue: row.venue ?? undefined, attended: row.attendance.attended, total: row.attendance.total, syncedAt: row.attendance.syncedAt ?? undefined }] : []),
      classes: classRows.flatMap(row => row.courseId ? [{ id: row.id, courseId: row.courseId, startsAt: row.startsAt, endsAt: row.endsAt, venue: row.venue ?? undefined, slot: row.slot ?? undefined, syncedAt: row.syncedAt }] : []),
      milestones: milestoneRows.map(row => ({ ...row, kind: row.kind as MilestoneKind })),
    };
}

const getCachedPlannerRepositoryData = cachedJson(
  "attendance-planner-data-v2",
  [CACHE_TAGS.academic, CACHE_TAGS.calendar],
  loadPlannerRepositoryData,
);

export const attendancePlannerRepository: AttendancePlannerRepository = {
  load(userId, now) {
    return getCachedPlannerRepositoryData(userId, todayDateKey(now));
  },
};

function latest(values: Array<Date | undefined>) {
  return values.reduce<Date | null>((result, value) => !value ? result : !result || value > result ? value : result, null);
}

export async function getAttendancePlannerDataWithRepository(userId: string, config: AttendancePlannerConfig, now: Date, repository: AttendancePlannerRepository) {
  const data = await repository.load(userId, now);
  const milestonesBySemester = new Map<string, Map<MilestoneKind, PlannerRepositoryData["milestones"][number]>>();
  for (const milestone of data.milestones) {
    const semester = milestonesBySemester.get(milestone.semesterId) ?? new Map();
    if (!semester.has(milestone.kind)) semester.set(milestone.kind, milestone);
    milestonesBySemester.set(milestone.semesterId, semester);
  }
  const classesByCourse = new Map<string, PlannerRepositoryData["classes"]>();
  for (const entry of data.classes) classesByCourse.set(entry.courseId, [...(classesByCourse.get(entry.courseId) ?? []), entry]);

  const courses = data.courses.map(course => {
    const upcomingClasses = [...new Map((classesByCourse.get(course.id) ?? []).map(entry => [entry.id, entry])).values()]
      .filter(entry => entry.startsAt >= now);
    const semesterMilestones = milestonesBySemester.get(course.semesterId);
    const milestonePlans = (['CAT_1', 'CAT_2', 'FAT'] as MilestoneKind[]).map(kind => {
      const milestone = semesterMilestones?.get(kind);
      if (!milestone) return { kind, available: false as const };
      const matching = classesBeforeMilestone(upcomingClasses as PlannerScheduledClass[], milestone, now);
      const maximum = calculateMaximumSkips({ attendedClasses: course.attended, totalClasses: course.total, minimumAttendancePercent: config.minimumAttendancePercent, classesAvailable: matching.length });
      return { kind, available: true as const, title: milestone.title, startsAt: milestone.startsAt, boundary: milestoneBoundary(milestone), allDay: milestone.allDay, passed: milestoneBoundary(milestone) <= now, classesRemaining: matching.length, maximumSkips: maximum.maximumSkips, projectedMinimum: maximum.attendanceIfMaximumSkipped, attendAllPercentage: calculateAttendanceScenario({ attendedClasses: course.attended, totalClasses: course.total, futureClasses: matching.length, skippedClasses: 0 }).newPercentage, skipAllPercentage: calculateAttendanceScenario({ attendedClasses: course.attended, totalClasses: course.total, futureClasses: matching.length, skippedClasses: matching.length }).newPercentage };
    });
    return { ...course, currentPercentage: attendancePercentage(course.attended, course.total), status: attendanceStatus(course.attended, course.total, config.minimumAttendancePercent), upcomingClasses, milestones: milestonePlans };
  });

  return {
    config,
    courses,
    safeCourses: courses.filter(course => course.status === "SAFE" || course.status === "AT_LIMIT").length,
    freshness: { attendance: latest(data.courses.map(course => course.syncedAt)), schedule: latest(data.classes.map(entry => entry.syncedAt)), academicCalendar: latest(data.milestones.map(item => item.syncedAt)) },
    hasSchedule: data.classes.length > 0,
    hasMilestones: data.milestones.length > 0,
  };
}

export function getAttendancePlannerData(userId: string, config: AttendancePlannerConfig = DEFAULT_ATTENDANCE_PLANNER_CONFIG, now = new Date()) {
  return getAttendancePlannerDataWithRepository(userId, config, now, attendancePlannerRepository);
}
