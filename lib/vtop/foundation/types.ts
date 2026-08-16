import type { VtopSessionData } from "../types";

export interface FoundationProviderOptions { semesterId?: string }
export interface NormalizedSemesterRef { externalId: string; name: string }

export interface NormalizedAssignment {
  externalId?: string; identityKey: string; courseExternalId?: string; courseCode?: string; courseTitle?: string;
  title: string; description?: string; dueAt?: Date; dueAllDay: boolean; status: "UPCOMING" | "SUBMITTED" | "GRADED" | "OVERDUE";
}
export interface NormalizedAssignmentsPayload { semester: NormalizedSemesterRef; assignments: NormalizedAssignment[] }

export type NormalizedAcademicEventKind = "CAT_1" | "CAT_2" | "FAT" | "HOLIDAY" | "UNIVERSITY_EVENT" | "ACADEMIC_DEADLINE" | "OTHER";
export interface NormalizedAcademicEvent {
  externalId?: string; identityKey: string; title: string; description?: string; startsAt: Date; endsAt?: Date;
  allDay: boolean; kind: NormalizedAcademicEventKind; category?: string;
}
export interface NormalizedAcademicEventsPayload { semester: NormalizedSemesterRef; events: NormalizedAcademicEvent[] }

export interface NormalizedStaffCourse {
  identityKey: string; semesterExternalId: string; courseExternalId?: string; courseCode?: string; courseTitle?: string;
}
export interface NormalizedStaff {
  externalId?: string; identityKey: string; name: string; email?: string; department?: string; designation?: string; courses: NormalizedStaffCourse[];
}
export interface NormalizedStaffPayload { semester: NormalizedSemesterRef; staff: NormalizedStaff[] }

export interface AssignmentsProviderClient { getAssignments(session: VtopSessionData, options?: FoundationProviderOptions): Promise<unknown> }
export interface AcademicEventsProviderClient { getCalendarEvents(session: VtopSessionData, options?: FoundationProviderOptions): Promise<unknown> }
export interface StaffProviderClient { getStaff(session: VtopSessionData, options?: FoundationProviderOptions): Promise<unknown> }
export interface AssignmentsRepository { save(userId: string, payload: NormalizedAssignmentsPayload): Promise<void> }
export interface AcademicEventsRepository { save(userId: string, payload: NormalizedAcademicEventsPayload): Promise<void> }
export interface StaffRepository { save(userId: string, payload: NormalizedStaffPayload): Promise<void> }
