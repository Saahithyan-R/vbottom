import { DEFAULT_VIT_GRADE_SCALE, gradeScaleEntry, normalizeGrade } from "./grade-scale";
import type { CalculatorCourse, CgpaCalculation, EvaluatedCourse, GpaCalculation, GradeScale, TargetCgpaResult } from "./types";

function courseCodeKey(course: CalculatorCourse) {
  return course.courseCode?.trim().toUpperCase();
}

function evaluateCourse(course: CalculatorCourse, duplicate: boolean, scale: GradeScale): EvaluatedCourse {
  const normalizedGrade = normalizeGrade(course.grade);
  const credits = course.credits;
  const base = { ...course, normalizedGrade, duplicate };
  if (credits === null || credits === undefined) return { ...base, included: false, exclusionReason: "MISSING_CREDITS" };
  if (!Number.isFinite(credits) || credits < 0) return { ...base, included: false, exclusionReason: "INVALID_CREDITS" };
  if (credits === 0) return { ...base, included: false, exclusionReason: "ZERO_CREDITS" };
  if (!normalizedGrade) return { ...base, included: false, exclusionReason: "MISSING_GRADE" };
  const definition = gradeScaleEntry(normalizedGrade, scale);
  if (!definition) return { ...base, included: false, exclusionReason: "UNKNOWN_GRADE" };
  if (!definition.gpaBearing || definition.points === undefined) {
    const unsupported = normalizedGrade === "A+" || normalizedGrade === "B+";
    return { ...base, included: false, exclusionReason: unsupported ? "UNSUPPORTED_GRADE" : "NON_GPA_GRADE" };
  }
  return { ...base, included: true, gradePoints: definition.points, qualityPoints: credits * definition.points };
}

export function calculateGpa(courses: readonly CalculatorCourse[], scale: GradeScale = DEFAULT_VIT_GRADE_SCALE): GpaCalculation {
  const counts = new Map<string, number>();
  for (const course of courses) {
    const key = courseCodeKey(course);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const duplicateCourseCodes = [...counts].filter(([, count]) => count > 1).map(([code]) => code);
  const evaluated = courses.map(course => {
    const key = courseCodeKey(course);
    return evaluateCourse(course, Boolean(key && (counts.get(key) ?? 0) > 1), scale);
  });
  const included = evaluated.filter(course => course.included);
  const excluded = evaluated.filter(course => !course.included);
  const totalCredits = included.reduce((total, course) => total + (course.credits ?? 0), 0);
  const earnedGradePoints = included.reduce((total, course) => total + (course.qualityPoints ?? 0), 0);
  return {
    gpa: totalCredits > 0 ? earnedGradePoints / totalCredits : undefined,
    totalCredits,
    earnedGradePoints,
    included,
    excluded,
    duplicateCourseCodes,
    complete: excluded.every(course => course.exclusionReason === "NON_GPA_GRADE" || course.exclusionReason === "ZERO_CREDITS"),
  };
}

export function calculateCgpa(
  courses: readonly CalculatorCourse[],
  options: { expectedCompletedCredits?: number; scale?: GradeScale } = {},
): CgpaCalculation {
  const calculation = calculateGpa(courses, options.scale);
  const enoughCredits = options.expectedCompletedCredits === undefined
    || calculation.totalCredits >= options.expectedCompletedCredits;
  return {
    ...calculation,
    expectedCompletedCredits: options.expectedCompletedCredits,
    enoughUnderlyingData: calculation.complete && calculation.totalCredits > 0 && enoughCredits && calculation.duplicateCourseCodes.length === 0,
  };
}

export function calculateTargetCgpa(input: {
  currentCgpa: number;
  completedCredits: number;
  remainingCredits: number;
  targetCgpa: number;
  earnedGradePoints?: number;
  maximumPoints?: number;
}): TargetCgpaResult {
  const maximum = input.maximumPoints ?? DEFAULT_VIT_GRADE_SCALE.maximumPoints;
  const values = [input.currentCgpa, input.completedCredits, input.remainingCredits, input.targetCgpa, maximum];
  if (values.some(value => !Number.isFinite(value)) || input.completedCredits < 0 || input.remainingCredits < 0 || input.currentCgpa < 0 || input.currentCgpa > maximum || input.targetCgpa < 0 || input.targetCgpa > maximum || maximum <= 0) {
    return { status: "INVALID", maximumPossibleAverage: maximum, reason: "Enter valid values within the configured grade scale." };
  }
  const currentPoints = input.earnedGradePoints !== undefined && Number.isFinite(input.earnedGradePoints) && input.earnedGradePoints >= 0
    ? input.earnedGradePoints
    : input.currentCgpa * input.completedCredits;
  const totalCredits = input.completedCredits + input.remainingCredits;
  if (totalCredits === 0) return { status: "INVALID", maximumPossibleAverage: maximum, reason: "At least one completed or remaining credit is required." };
  const currentAverage = input.completedCredits > 0 ? currentPoints / input.completedCredits : 0;
  if (input.remainingCredits === 0) {
    return input.targetCgpa <= currentAverage
      ? { status: "ACHIEVED", maximumPossibleAverage: maximum, projectedMaximumCgpa: currentAverage }
      : { status: "NOT_ACHIEVABLE", maximumPossibleAverage: maximum, projectedMaximumCgpa: currentAverage, reason: "No remaining credits are available to change the CGPA." };
  }
  const requiredFutureAverage = ((input.targetCgpa * totalCredits) - currentPoints) / input.remainingCredits;
  const projectedMaximumCgpa = (currentPoints + maximum * input.remainingCredits) / totalCredits;
  if (input.completedCredits > 0 && input.targetCgpa <= currentAverage) return { status: "ACHIEVED", requiredFutureAverage, maximumPossibleAverage: maximum, projectedMaximumCgpa };
  return {
    status: requiredFutureAverage <= maximum && requiredFutureAverage >= 0 ? "ACHIEVABLE" : "NOT_ACHIEVABLE",
    requiredFutureAverage,
    maximumPossibleAverage: maximum,
    projectedMaximumCgpa,
    ...(requiredFutureAverage > maximum ? { reason: "The required future GPA exceeds the maximum configured grade point." } : {}),
  };
}

export function simulateGpa(input: {
  courses: readonly CalculatorCourse[];
  gradeOverrides?: Readonly<Record<string, string>>;
  addedCourses?: readonly CalculatorCourse[];
  removedCourseIds?: readonly string[];
  scale?: GradeScale;
}) {
  const removed = new Set(input.removedCourseIds ?? []);
  const currentCourses = input.courses.filter(course => !removed.has(course.id));
  const projectedCourses: CalculatorCourse[] = [
    ...currentCourses.map(course => ({ ...course, grade: input.gradeOverrides?.[course.id] ?? course.grade })),
    ...(input.addedCourses ?? []),
  ];
  return {
    current: calculateGpa(currentCourses, input.scale),
    projected: calculateGpa(projectedCourses, input.scale),
    courses: projectedCourses,
  };
}
