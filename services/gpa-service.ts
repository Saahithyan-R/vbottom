import "server-only";
import { calculateCgpa, calculateGpa } from "@/lib/gpa/calculations";
import type { CalculatorCourse } from "@/lib/gpa/types";
import { getAcademicResults } from "@/services/grades-service";

function calculatorCourses(grades: { id: string; courseCode: string; courseTitle: string; credits?: number; grade?: string }[]): CalculatorCourse[] {
  return grades.map(grade => ({ id: grade.id, courseCode: grade.courseCode, courseName: grade.courseTitle, credits: grade.credits, grade: grade.grade, source: "VTOP" }));
}

export async function getGpaDashboardSummary(userId: string) {
  const results = await getAcademicResults(userId);
  const allCourses = results.semesters.flatMap(semester => calculatorCourses(semester.grades));
  const calculated = calculateCgpa(allCourses, { expectedCompletedCredits: results.summary.creditsEarned });
  const latestSemester = results.semesters[0];
  const latestCalculation = latestSemester ? calculateGpa(calculatorCourses(latestSemester.grades)) : undefined;
  return {
    currentCgpa: results.summary.cgpa,
    calculatedCgpa: calculated.enoughUnderlyingData ? calculated.gpa : undefined,
    creditsEarned: results.summary.creditsEarned,
    creditsRemaining: results.summary.creditsRequired !== undefined && results.summary.creditsEarned !== undefined
      ? Math.max(0, results.summary.creditsRequired - results.summary.creditsEarned)
      : undefined,
    currentSemesterGpa: latestSemester?.sgpa ?? (latestCalculation?.complete ? latestCalculation.gpa : undefined),
    latestGrades: latestSemester?.grades.slice(0, 5) ?? [],
  };
}
