import { indiaDateKey, parseIndiaDateTime } from "@/lib/calendar/date-time";
import type { AttendanceCounts, AttendancePlannerStatus, AttendanceScenarioInput, AttendanceScenarioResult, MaximumSkipsInput, MaximumSkipsResult, PlannerMilestoneBoundary, PlannerScheduledClass } from "./types";

export const DEFAULT_MINIMUM_ATTENDANCE_PERCENT = 75;
export const DEFAULT_ATTENDANCE_PLANNER_CONFIG = { minimumAttendancePercent: DEFAULT_MINIMUM_ATTENDANCE_PERCENT } as const;
const THRESHOLD_SCALE = 100;
const PERCENT_SCALE = 100 * THRESHOLD_SCALE;

function nonNegativeInteger(value: number, label: string) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${label} must be a non-negative safe integer.`);
}

function validateCounts({ attendedClasses, totalClasses }: AttendanceCounts) {
  nonNegativeInteger(attendedClasses, "Attended classes");
  nonNegativeInteger(totalClasses, "Total classes");
  if (attendedClasses > totalClasses) throw new Error("Attended classes cannot exceed total classes.");
}

export function thresholdUnits(minimumAttendancePercent: number) {
  if (!Number.isFinite(minimumAttendancePercent) || minimumAttendancePercent < 0 || minimumAttendancePercent > 100) throw new Error("Attendance threshold must be between 0 and 100.");
  const units = Math.round(minimumAttendancePercent * THRESHOLD_SCALE);
  if (Math.abs(units / THRESHOLD_SCALE - minimumAttendancePercent) > Number.EPSILON * 100) throw new Error("Attendance threshold supports at most two decimal places.");
  return units;
}

export function attendancePercentage(attendedClasses: number, totalClasses: number) {
  validateCounts({ attendedClasses, totalClasses });
  return totalClasses === 0 ? 0 : (attendedClasses / totalClasses) * 100;
}

export function attendanceStatus(attendedClasses: number, totalClasses: number, minimumAttendancePercent: number): AttendancePlannerStatus {
  validateCounts({ attendedClasses, totalClasses });
  const threshold = thresholdUnits(minimumAttendancePercent);
  if (totalClasses === 0) return "NO_CLASSES";
  const left = BigInt(attendedClasses) * BigInt(PERCENT_SCALE);
  const right = BigInt(totalClasses) * BigInt(threshold);
  if (left < right) return "BELOW_THRESHOLD";
  if (left === right) return "AT_LIMIT";
  return "SAFE";
}

export function calculateMaximumSkips(input: MaximumSkipsInput): MaximumSkipsResult {
  validateCounts(input);
  nonNegativeInteger(input.classesAvailable, "Classes available");
  const threshold = thresholdUnits(input.minimumAttendancePercent);
  const currentPercentage = attendancePercentage(input.attendedClasses, input.totalClasses);
  const currentStatus = attendanceStatus(input.attendedClasses, input.totalClasses, input.minimumAttendancePercent);
  if (currentStatus === "NO_CLASSES" || currentStatus === "BELOW_THRESHOLD" || currentStatus === "AT_LIMIT") {
    return { maximumSkips: 0, classesAvailable: input.classesAvailable, attendanceIfNoClassesMissed: currentPercentage, attendanceIfMaximumSkipped: currentPercentage, ...(input.classesAvailable > 0 ? { attendanceIfOneMoreSkipped: attendancePercentage(input.attendedClasses, input.totalClasses + 1) } : {}), status: currentStatus };
  }
  if (threshold === 0) {
    const maximumSkips = input.classesAvailable;
    return { maximumSkips, classesAvailable: input.classesAvailable, attendanceIfNoClassesMissed: currentPercentage, attendanceIfMaximumSkipped: attendancePercentage(input.attendedClasses, input.totalClasses + maximumSkips), status: "SAFE" };
  }
  const maximumTotalAtThreshold = (BigInt(input.attendedClasses) * BigInt(PERCENT_SCALE)) / BigInt(threshold);
  const mathematicallyAvailable = maximumTotalAtThreshold > BigInt(input.totalClasses) ? Number(maximumTotalAtThreshold - BigInt(input.totalClasses)) : 0;
  const maximumSkips = Math.min(input.classesAvailable, mathematicallyAvailable);
  const attendanceIfMaximumSkipped = attendancePercentage(input.attendedClasses, input.totalClasses + maximumSkips);
  const attendanceIfOneMoreSkipped = maximumSkips < input.classesAvailable ? attendancePercentage(input.attendedClasses, input.totalClasses + maximumSkips + 1) : undefined;
  return { maximumSkips, classesAvailable: input.classesAvailable, attendanceIfNoClassesMissed: currentPercentage, attendanceIfMaximumSkipped, attendanceIfOneMoreSkipped, status: maximumSkips === 0 ? "AT_LIMIT" : "SAFE" };
}

export function calculateAttendanceScenario(input: AttendanceScenarioInput): AttendanceScenarioResult {
  validateCounts(input);
  nonNegativeInteger(input.futureClasses, "Future classes");
  nonNegativeInteger(input.skippedClasses, "Skipped classes");
  if (input.skippedClasses > input.futureClasses) throw new Error("Skipped classes cannot exceed future classes.");
  const attendedFutureClasses = input.futureClasses - input.skippedClasses;
  const newAttended = input.attendedClasses + attendedFutureClasses;
  const newTotal = input.totalClasses + input.futureClasses;
  return { newAttended, newTotal, attendedFutureClasses, skippedClasses: input.skippedClasses, newPercentage: attendancePercentage(newAttended, newTotal) };
}

export function canSkipUpcomingClass(input: AttendanceCounts & { minimumAttendancePercent: number }) {
  const scenario = calculateAttendanceScenario({ ...input, futureClasses: 1, skippedClasses: 1 });
  const status = attendanceStatus(scenario.newAttended, scenario.newTotal, input.minimumAttendancePercent);
  return { safe: status === "SAFE" || status === "AT_LIMIT", projectedPercentage: scenario.newPercentage, status };
}

export function milestoneBoundary(milestone: PlannerMilestoneBoundary) {
  if (Number.isNaN(milestone.startsAt.getTime())) throw new Error("Milestone date is invalid.");
  return milestone.allDay ? parseIndiaDateTime(indiaDateKey(milestone.startsAt, true)) : milestone.startsAt;
}

export function classesBeforeMilestone(classes: PlannerScheduledClass[], milestone: PlannerMilestoneBoundary, from: Date) {
  if (Number.isNaN(from.getTime())) throw new Error("Planning start date is invalid.");
  const boundary = milestoneBoundary(milestone);
  const unique = new Map<string, PlannerScheduledClass>();
  for (const entry of classes) {
    if (!entry.id || !entry.courseId || Number.isNaN(entry.startsAt.getTime())) throw new Error("Scheduled class data is invalid.");
    unique.set(entry.id, entry);
  }
  return [...unique.values()].filter(entry => entry.startsAt >= from && entry.startsAt < boundary).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}
