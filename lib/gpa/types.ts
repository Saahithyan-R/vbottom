export type GradeSource = "VTOP" | "USER";

export interface GradeScaleEntry {
  grade: string;
  points?: number;
  gpaBearing: boolean;
  description: string;
}

export interface GradeScale {
  id: string;
  name: string;
  maximumPoints: number;
  entries: readonly GradeScaleEntry[];
}

export interface CalculatorCourse {
  id: string;
  courseCode?: string;
  courseName: string;
  credits?: number | null;
  grade?: string | null;
  source?: GradeSource;
}

export type CourseExclusionReason =
  | "MISSING_CREDITS"
  | "INVALID_CREDITS"
  | "ZERO_CREDITS"
  | "MISSING_GRADE"
  | "UNKNOWN_GRADE"
  | "NON_GPA_GRADE"
  | "UNSUPPORTED_GRADE";

export interface EvaluatedCourse extends CalculatorCourse {
  normalizedGrade?: string;
  gradePoints?: number;
  qualityPoints?: number;
  included: boolean;
  exclusionReason?: CourseExclusionReason;
  duplicate: boolean;
}

export interface GpaCalculation {
  gpa?: number;
  totalCredits: number;
  earnedGradePoints: number;
  included: EvaluatedCourse[];
  excluded: EvaluatedCourse[];
  duplicateCourseCodes: string[];
  complete: boolean;
}

export interface CgpaCalculation extends GpaCalculation {
  enoughUnderlyingData: boolean;
  expectedCompletedCredits?: number;
}

export type TargetStatus = "ACHIEVED" | "ACHIEVABLE" | "NOT_ACHIEVABLE" | "INVALID";

export interface TargetCgpaResult {
  status: TargetStatus;
  requiredFutureAverage?: number;
  maximumPossibleAverage: number;
  projectedMaximumCgpa?: number;
  reason?: string;
}
