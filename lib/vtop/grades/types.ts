import type { VtopSessionData } from "../types";

export interface GradesProviderOptions {
  semesterId?: string;
}

export interface NormalizedAcademicSummary {
  creditsRequired?: number;
  creditsEarned?: number;
  cgpa?: number;
}

export interface NormalizedCourseGrade {
  externalId?: string;
  identityKey: string;
  courseExternalId?: string;
  courseCode: string;
  courseTitle: string;
  credits?: number;
  grade?: string;
  gradePoint?: number;
}

export interface NormalizedSemesterResult {
  externalId: string;
  name: string;
  academicPeriod?: string;
  sgpa?: number;
  cgpa?: number;
  creditsEarned?: number;
  creditsRequired?: number;
  grades: NormalizedCourseGrade[];
}

export interface NormalizedGradesPayload {
  summary: NormalizedAcademicSummary;
  semesters: NormalizedSemesterResult[];
}

export interface GradesProviderClient {
  getGrades(session: VtopSessionData, options?: GradesProviderOptions): Promise<unknown>;
}

export interface GradesRepository {
  save(userId: string, grades: NormalizedGradesPayload): Promise<void>;
}
