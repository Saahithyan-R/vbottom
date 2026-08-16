import type { GradeScale, GradeScaleEntry } from "./types";

// VIT FFCS Academic Regulations, Annexure VI. A+/B+ are retained as explicit
// unsupported inputs because they are not grades in the official VIT scale.
export const DEFAULT_VIT_GRADE_SCALE: GradeScale = {
  id: "vit-ffcs",
  name: "VIT FFCS official scale",
  maximumPoints: 10,
  entries: [
    { grade: "S", points: 10, gpaBearing: true, description: "Performance grade" },
    { grade: "A", points: 9, gpaBearing: true, description: "Performance grade" },
    { grade: "B", points: 8, gpaBearing: true, description: "Performance grade" },
    { grade: "C", points: 7, gpaBearing: true, description: "Performance grade" },
    { grade: "D", points: 6, gpaBearing: true, description: "Performance grade" },
    { grade: "E", points: 5, gpaBearing: true, description: "Performance grade" },
    { grade: "F", points: 0, gpaBearing: true, description: "Failed course; zero grade points" },
    { grade: "N", points: 0, gpaBearing: true, description: "Not completed; zero grade points" },
    { grade: "N1", points: 0, gpaBearing: true, description: "Not completed; zero grade points" },
    { grade: "N2", points: 0, gpaBearing: true, description: "Debarred for attendance; zero grade points" },
    { grade: "N3", points: 0, gpaBearing: true, description: "Absent from FAT; zero grade points" },
    { grade: "N4", points: 0, gpaBearing: true, description: "Disciplinary grade; zero grade points" },
    { grade: "W", gpaBearing: false, description: "Withdrawn; excluded from GPA/CGPA" },
    { grade: "U", gpaBearing: false, description: "Audit course; excluded from GPA/CGPA" },
    { grade: "P", gpaBearing: false, description: "Pass/fail course; excluded from GPA/CGPA" },
    { grade: "Y", gpaBearing: false, description: "Course not yet complete; excluded" },
    { grade: "A+", gpaBearing: false, description: "Not defined by the official VIT FFCS scale" },
    { grade: "B+", gpaBearing: false, description: "Not defined by the official VIT FFCS scale" },
  ],
};

export function normalizeGrade(value: string | null | undefined) {
  return value?.trim().toUpperCase() || undefined;
}

export function gradeScaleEntry(grade: string | null | undefined, scale: GradeScale = DEFAULT_VIT_GRADE_SCALE): GradeScaleEntry | undefined {
  const normalized = normalizeGrade(grade);
  return normalized ? scale.entries.find(entry => entry.grade === normalized) : undefined;
}

export function configuredGpaGrades(scale: GradeScale = DEFAULT_VIT_GRADE_SCALE) {
  return scale.entries.filter(entry => entry.gpaBearing && entry.points !== undefined);
}
