import { describe, expect, it } from "vitest";
import { normalizeGradesResponse } from "../normalizer";

// This is test-only mock data for VBottom's interim marksRes contract.
const course = (overrides: Record<string, unknown> = {}) => ({
  courseId: "COURSE-001",
  externalId: "GRADE-001",
  courseCode: "CSE2001",
  courseTitle: "Database Systems",
  credits: "4.0",
  grade: "A",
  gradePoint: "9",
  ...overrides,
});

const semester = (overrides: Record<string, unknown> = {}) => ({
  semesterId: "SM-2026-FALL",
  semesterName: "Fall Semester 2026-27",
  academicPeriod: "2026-27",
  sgpa: "8.75",
  creditsEarned: "20.0",
  courses: [course()],
  ...overrides,
});

describe("normalizeGradesResponse", () => {
  it("normalizes the observed current CGPA response", () => {
    const result = normalizeGradesResponse({ marksRes: { courses: [], cgpa: { creditsRequired: "160", creditsEarned: "45.0", cgpa: "8.82" } } });
    expect(result.summary).toEqual({ creditsRequired: 160, creditsEarned: 45, cgpa: 8.82 });
    expect(result.semesters).toEqual([]);
  });

  it("keeps credits required and earned independent when CGPA is missing", () => {
    const result = normalizeGradesResponse({ marksRes: { courses: [], cgpa: { creditsRequired: "160.0", creditsEarned: "45.5" } } });
    expect(result.summary).toEqual({ creditsRequired: 160, creditsEarned: 45.5, cgpa: undefined });
  });

  it("normalizes multiple semesters without deriving SGPA", () => {
    const result = normalizeGradesResponse({ marksRes: { courses: [], semesters: [
      semester(),
      semester({ semesterId: "SM-2026-WINTER", semesterName: "Winter Semester 2025-26", academicPeriod: "2025-26", sgpa: "9.10", courses: [] }),
    ] } });
    expect(result.semesters.map(item => ({ id: item.externalId, sgpa: item.sgpa }))).toEqual([
      { id: "SM-2026-FALL", sgpa: 8.75 },
      { id: "SM-2026-WINTER", sgpa: 9.1 },
    ]);
  });

  it("normalizes multiple course grades", () => {
    const result = normalizeGradesResponse({ marksRes: { courses: [], semesters: [semester({ courses: [
      course(),
      course({ courseId: "COURSE-002", externalId: "GRADE-002", courseCode: "MAT2001", courseTitle: "Probability", grade: "S", gradePoint: "10" }),
    ] })] } });
    expect(result.semesters[0].grades.map(item => item.courseCode)).toEqual(["CSE2001", "MAT2001"]);
  });

  it("leaves missing SGPA unavailable even when current CGPA exists", () => {
    const result = normalizeGradesResponse({ marksRes: { courses: [], cgpa: { cgpa: "8.82" }, semesters: [semester({ sgpa: null })] } });
    expect(result.summary.cgpa).toBe(8.82);
    expect(result.semesters[0].sgpa).toBeUndefined();
  });

  it("leaves current CGPA unavailable when it is not supplied", () => {
    const result = normalizeGradesResponse({ marksRes: { courses: [], semesters: [semester()] } });
    expect(result.summary.cgpa).toBeUndefined();
    expect(result.semesters[0].sgpa).toBe(8.75);
  });

  it("accepts optional grade, credit, grade-point, and provider IDs", () => {
    const result = normalizeGradesResponse({ marksRes: { courses: [], semesters: [semester({ courses: [course({ courseId: null, externalId: null, credits: null, grade: null, gradePoint: null })] })] } });
    const grade = result.semesters[0].grades[0];
    expect(grade.grade).toBeUndefined();
    expect(grade.credits).toBeUndefined();
    expect(grade.gradePoint).toBeUndefined();
    expect(grade.identityKey).toMatch(/^natural:[a-f0-9]{64}$/);
  });

  it("rejects invalid numeric values rather than converting them to zero", () => {
    expect(() => normalizeGradesResponse({ marksRes: { courses: [], cgpa: { creditsEarned: "forty-five" } } })).toThrowError(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
    expect(() => normalizeGradesResponse({ marksRes: { courses: [], cgpa: { cgpa: "10.5" } } })).toThrowError(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
    expect(() => normalizeGradesResponse({ marksRes: { courses: [], semesters: [semester({ courses: [course({ gradePoint: "11" })] })] } })).toThrowError(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
  });

  it("strictly rejects invalid provider response shapes and unknown fields", () => {
    expect(() => normalizeGradesResponse({ marksRes: { courses: "invalid" } })).toThrowError(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
    expect(() => normalizeGradesResponse({ marksRes: { courses: [], invented: true } })).toThrowError(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
    expect(() => normalizeGradesResponse({ marksRes: { courses: [{ ...course(), semesterId: null }] } })).toThrowError(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
  });

  it("accepts an empty grades response", () => {
    expect(normalizeGradesResponse({ marksRes: { courses: [] } })).toEqual({ summary: {}, semesters: [] });
  });

  it("groups top-level course results by their explicit provider semester", () => {
    const result = normalizeGradesResponse({ marksRes: { courses: [course({ semesterId: "SM-1", semesterName: "Semester One" }), course({ semesterId: "SM-2", semesterName: "Semester Two", externalId: "GRADE-2" })] } });
    expect(result.semesters.map(item => ({ id: item.externalId, count: item.grades.length }))).toEqual([{ id: "SM-1", count: 1 }, { id: "SM-2", count: 1 }]);
  });
});
