import type { VtopSessionData } from "../types";

export type NormalizedAttendanceStatus = "PRESENT" | "ABSENT" | "ON_DUTY" | "CANCELLED";

export interface NormalizedAttendanceRecord {
  externalId: string;
  date: Date;
  status: NormalizedAttendanceStatus;
}

export interface NormalizedAttendanceCourse {
  externalId: string;
  courseCode: string;
  courseTitle: string;
  courseType?: string;
  slotName?: string;
  faculty?: string;
  attendedClasses: number;
  totalClasses: number;
  attendancePercentage: number;
  providerPercentage?: number;
  credits?: number;
  venue?: string;
  category?: string;
  records: NormalizedAttendanceRecord[];
}

export interface NormalizedAttendancePayload {
  semesterId: string;
  semesterName: string;
  courses: NormalizedAttendanceCourse[];
}

export interface AttendanceProviderClient {
  getAttendance(session: VtopSessionData): Promise<unknown>;
}

export interface AttendanceRepository {
  save(userId: string, attendance: NormalizedAttendancePayload): Promise<void>;
}
