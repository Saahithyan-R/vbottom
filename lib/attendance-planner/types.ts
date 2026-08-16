export interface AttendancePlannerConfig {
  minimumAttendancePercent: number;
}

export type AttendancePlannerStatus = "SAFE" | "AT_LIMIT" | "BELOW_THRESHOLD" | "NO_CLASSES";

export interface AttendanceCounts {
  attendedClasses: number;
  totalClasses: number;
}

export interface MaximumSkipsInput extends AttendanceCounts {
  minimumAttendancePercent: number;
  classesAvailable: number;
}

export interface MaximumSkipsResult {
  maximumSkips: number;
  classesAvailable: number;
  attendanceIfNoClassesMissed: number;
  attendanceIfMaximumSkipped: number;
  attendanceIfOneMoreSkipped?: number;
  status: AttendancePlannerStatus;
}

export interface AttendanceScenarioInput extends AttendanceCounts {
  futureClasses: number;
  skippedClasses: number;
}

export interface AttendanceScenarioResult {
  newAttended: number;
  newTotal: number;
  attendedFutureClasses: number;
  skippedClasses: number;
  newPercentage: number;
}

export interface PlannerScheduledClass {
  id: string;
  courseId: string;
  startsAt: Date;
}

export interface PlannerMilestoneBoundary {
  startsAt: Date;
  allDay: boolean;
}
