import { describe, expect, it } from "vitest";
import { calculateCgpa, calculateGpa, calculateTargetCgpa, simulateGpa } from "../calculations";
import { DEFAULT_VIT_GRADE_SCALE } from "../grade-scale";
import type { CalculatorCourse } from "../types";

function course(id: string, credits: number | null | undefined, grade: string | null | undefined, code = id): CalculatorCourse {
  return { id, courseCode: code, courseName: `Course ${id}`, credits, grade, source: "USER" };
}

describe("GPA calculation", () => {
  it("calculates one course", () => { expect(calculateGpa([course("one", 4, "S")]).gpa).toBe(10); });
  it("calculates multiple courses", () => { expect(calculateGpa([course("a", 4, "A"), course("b", 4, "B")]).gpa).toBe(8.5); });
  it("weights different credits", () => { expect(calculateGpa([course("a", 4, "S"), course("b", 2, "B")]).gpa).toBeCloseTo(9.333333333333334); });
  it("handles A+ explicitly as unsupported", () => { expect(calculateGpa([course("a", 4, "A+")]).excluded[0].exclusionReason).toBe("UNSUPPORTED_GRADE"); });
  it("allows A+ when an alternate configured scale defines it", () => { const scale = { ...DEFAULT_VIT_GRADE_SCALE, id: "custom", entries: [{ grade: "A+", points: 10, gpaBearing: true, description: "Custom grade" }] }; expect(calculateGpa([course("a", 4, "A+")], scale).gpa).toBe(10); });
  it("maps A to 9", () => { expect(calculateGpa([course("a", 1, "A")]).earnedGradePoints).toBe(9); });
  it("handles B+ explicitly as unsupported", () => { expect(calculateGpa([course("b", 4, "B+")]).excluded[0].exclusionReason).toBe("UNSUPPORTED_GRADE"); });
  it("maps B to 8", () => { expect(calculateGpa([course("b", 1, "B")]).earnedGradePoints).toBe(8); });
  it("maps C to 7", () => { expect(calculateGpa([course("c", 1, "C")]).earnedGradePoints).toBe(7); });
  it("includes F with zero points", () => { const result = calculateGpa([course("f", 3, "F")]); expect(result).toMatchObject({ gpa: 0, totalCredits: 3, earnedGradePoints: 0 }); });
  it("includes N with zero points", () => { const result = calculateGpa([course("n", 3, "N")]); expect(result).toMatchObject({ gpa: 0, totalCredits: 3 }); });
  it("excludes non-GPA grades", () => { const result = calculateGpa([course("p", 3, "P")]); expect(result.excluded[0].exclusionReason).toBe("NON_GPA_GRADE"); expect(result.complete).toBe(true); });
  it("excludes zero-credit courses", () => { expect(calculateGpa([course("zero", 0, "S")]).excluded[0].exclusionReason).toBe("ZERO_CREDITS"); });
  it("reports missing credits", () => { const result = calculateGpa([course("missing", undefined, "A")]); expect(result.excluded[0].exclusionReason).toBe("MISSING_CREDITS"); expect(result.complete).toBe(false); });
  it("reports negative credits", () => { expect(calculateGpa([course("negative", -1, "A")]).excluded[0].exclusionReason).toBe("INVALID_CREDITS"); });
  it("reports non-finite credits", () => { expect(calculateGpa([course("invalid", Number.NaN, "A")]).excluded[0].exclusionReason).toBe("INVALID_CREDITS"); });
  it("reports invalid grades", () => { expect(calculateGpa([course("invalid", 3, "Z")]).excluded[0].exclusionReason).toBe("UNKNOWN_GRADE"); });
  it("reports an empty grade", () => { expect(calculateGpa([course("empty", 3, "")]).excluded[0].exclusionReason).toBe("MISSING_GRADE"); });
  it("uses decimal credits without intermediate rounding", () => { expect(calculateGpa([course("a", 1.5, "S"), course("b", 2.5, "A")]).gpa).toBe(9.375); });
  it("preserves repeated courses and flags them", () => { const result = calculateGpa([course("attempt-1", 3, "F", "CSE1001"), course("attempt-2", 3, "A", "CSE1001")]); expect(result.included).toHaveLength(2); expect(result.duplicateCourseCodes).toEqual(["CSE1001"]); });
});

describe("CGPA calculation", () => {
  it("combines multiple semesters from underlying courses", () => { expect(calculateCgpa([course("s1", 20, "B"), course("s2", 20, "A")]).gpa).toBe(8.5); });
  it("weights semesters with unequal credits", () => { expect(calculateCgpa([course("s1", 20, "B"), course("s2", 30, "A")]).gpa).toBe(8.6); });
  it("matches a simple average only when credits are equal", () => { expect(calculateCgpa([course("s1", 20, "A"), course("s2", 20, "B")]).gpa).toBe((9 + 8) / 2); });
  it("keeps a calculated value separate from a reported CGPA", () => { const reported = 8.82; const calculated = calculateCgpa([course("a", 4, "A"), course("b", 4, "B")]); expect(calculated.gpa).toBe(8.5); expect(reported).toBe(8.82); });
  it("marks complete history as sufficient", () => { expect(calculateCgpa([course("a", 4, "A")], { expectedCompletedCredits: 4 }).enoughUnderlyingData).toBe(true); });
  it("withholds calculated CGPA for incomplete credit history", () => { expect(calculateCgpa([course("a", 4, "A")], { expectedCompletedCredits: 8 }).enoughUnderlyingData).toBe(false); });
  it("withholds calculated CGPA when a grade is missing", () => { expect(calculateCgpa([course("a", 4, undefined)], { expectedCompletedCredits: 4 }).enoughUnderlyingData).toBe(false); });
  it("withholds calculated CGPA when repeated-attempt policy is unknown", () => { expect(calculateCgpa([course("a1", 4, "F", "CSE1"), course("a2", 4, "A", "CSE1")]).enoughUnderlyingData).toBe(false); });
});

describe("target CGPA calculation", () => {
  it("calculates an achievable target", () => { const result = calculateTargetCgpa({ currentCgpa: 8, completedCredits: 40, remainingCredits: 40, targetCgpa: 8.5 }); expect(result.status).toBe("ACHIEVABLE"); expect(result.requiredFutureAverage).toBe(9); });
  it("allows a target requiring exactly the maximum", () => { const result = calculateTargetCgpa({ currentCgpa: 8, completedCredits: 40, remainingCredits: 40, targetCgpa: 9 }); expect(result.status).toBe("ACHIEVABLE"); expect(result.requiredFutureAverage).toBe(10); });
  it("does not clamp an impossible target", () => { const result = calculateTargetCgpa({ currentCgpa: 8, completedCredits: 90, remainingCredits: 10, targetCgpa: 9 }); expect(result.status).toBe("NOT_ACHIEVABLE"); expect(result.requiredFutureAverage).toBe(18); });
  it("marks a target below the current CGPA as achieved", () => { expect(calculateTargetCgpa({ currentCgpa: 9, completedCredits: 40, remainingCredits: 20, targetCgpa: 8.5 }).status).toBe("ACHIEVED"); });
  it("handles zero remaining credits when already achieved", () => { expect(calculateTargetCgpa({ currentCgpa: 9, completedCredits: 40, remainingCredits: 0, targetCgpa: 9 }).status).toBe("ACHIEVED"); });
  it("handles zero remaining credits when impossible", () => { expect(calculateTargetCgpa({ currentCgpa: 8, completedCredits: 40, remainingCredits: 0, targetCgpa: 9 }).status).toBe("NOT_ACHIEVABLE"); });
  it("uses exact earned grade points when supplied", () => { const result = calculateTargetCgpa({ currentCgpa: 8.82, completedCredits: 45, remainingCredits: 115, targetCgpa: 9, earnedGradePoints: 397 }); expect(result.requiredFutureAverage).toBeCloseTo((1440 - 397) / 115); });
  it("supports the minimum possible target", () => { expect(calculateTargetCgpa({ currentCgpa: 0, completedCredits: 0, remainingCredits: 10, targetCgpa: 0 }).requiredFutureAverage).toBe(0); });
  it("rejects a target above the scale maximum", () => { expect(calculateTargetCgpa({ currentCgpa: 8, completedCredits: 10, remainingCredits: 10, targetCgpa: 11 }).status).toBe("INVALID"); });
  it("rejects a calculation with no credits", () => { expect(calculateTargetCgpa({ currentCgpa: 0, completedCredits: 0, remainingCredits: 0, targetCgpa: 0 }).status).toBe("INVALID"); });
});

describe("what-if simulation and data safety", () => {
  const original = [course("a", 4, "B"), course("b", 2, "A")];
  it("improves one grade", () => { const result = simulateGpa({ courses: original, gradeOverrides: { a: "S" } }); expect(result.projected.gpa).toBeGreaterThan(result.current.gpa!); });
  it("lowers one grade", () => { const result = simulateGpa({ courses: original, gradeOverrides: { b: "F" } }); expect(result.projected.gpa).toBeLessThan(result.current.gpa!); });
  it("changes multiple grades", () => { const result = simulateGpa({ courses: original, gradeOverrides: { a: "A", b: "S" } }); expect(result.projected.gpa).toBeCloseTo(9.333333333333334); });
  it("adds a future course", () => { const result = simulateGpa({ courses: original, addedCourses: [course("future", 4, "S")] }); expect(result.projected.totalCredits).toBe(10); });
  it("removes a future course", () => { const result = simulateGpa({ courses: original, removedCourseIds: ["b"] }); expect(result.projected.totalCredits).toBe(4); });
  it("respects different credit weights", () => { const result = simulateGpa({ courses: original, gradeOverrides: { a: "S", b: "F" } }); expect(result.projected.gpa).toBeCloseTo(6.666666666666667); });
  it("does not mutate synchronized input records", () => { const vtop = Object.freeze([{ ...course("vtop", 4, "B"), source: "VTOP" as const }]); const before = JSON.stringify(vtop); simulateGpa({ courses: vtop, gradeOverrides: { vtop: "S" } }); expect(JSON.stringify(vtop)).toBe(before); });
  it("preserves source metadata in projected rows", () => { expect(simulateGpa({ courses: [{ ...course("vtop", 4, "B"), source: "VTOP" }], gradeOverrides: { vtop: "S" } }).courses[0].source).toBe("VTOP"); });
  it("uses the configured maximum grade point", () => { expect(DEFAULT_VIT_GRADE_SCALE.maximumPoints).toBe(10); });
});
