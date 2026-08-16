import "server-only";
import { mockDashboardData, mockGrades } from "@/data/mock-data";
import type { AssignmentItem, AttendanceItem, ClassSession, DashboardData, GradeItem } from "@/lib/types";
import { getStoredAttendance } from "@/services/attendance-service";
import { getStoredSchedule } from "@/services/schedule-service";
import { prisma } from "@/lib/prisma";
import { DataSource } from "@prisma/client";
import { gradeScaleEntry } from "@/lib/gpa/grade-scale";
import { cachedJson, CACHE_TAGS } from "@/lib/server-cache";

// Phase 0 data boundary. Replace these implementations with a VTOP-backed
// adapter later; UI components should continue consuming the same contracts.
function indiaDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Kolkata" }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function indiaDayBoundary(dateKey: string) {
  return new Date(`${dateKey}T00:00:00+05:30`);
}

function attendanceStatus(percentage: number): AttendanceItem["status"] {
  return percentage >= 75 ? "safe" : percentage >= 65 ? "warning" : "critical";
}

const getDashboardSemester = cachedJson(
  "dashboard-semester-v1",
  [CACHE_TAGS.academic],
  (userId: string) => prisma.semester.findFirst({
    where: { userId, source: DataSource.VTOP, courses: { some: { attendance: { isNot: null } } } },
    orderBy: { updatedAt: "desc" },
    select: { name: true },
  }),
);

export async function getDashboardData(userId?: string): Promise<DashboardData> {
  if (!userId) return mockDashboardData;
  const today = indiaDateKey();
  const from = indiaDayBoundary(today);
  const to = new Date(from.getTime() + 86_400_000);
  const [attendance, schedule, semester] = await Promise.all([
    getStoredAttendance(userId),
    getStoredSchedule(userId, { from, to }),
    getDashboardSemester(userId),
  ]);
  const subjects = attendance.courses.map(course => ({
    courseId: course.id,
    code: course.code,
    name: course.title,
    attended: course.attended,
    total: course.total,
    percentage: course.percentage,
    status: attendanceStatus(course.percentage),
  }));
  const attended = attendance.courses.reduce((total, course) => total + course.attended, 0);
  const conducted = attendance.courses.reduce((total, course) => total + course.total, 0);
  const colors = ["#386a54", "#b46b35", "#5d56a5", "#3b6f8f"];
  const todaysClasses: ClassSession[] = schedule.entries.map((entry, index) => ({
    id: entry.id,
    code: entry.code,
    name: entry.title,
    faculty: entry.faculty ?? "Faculty not provided",
    room: entry.venue ?? "Venue not provided",
    color: colors[index % colors.length],
    credits: 0,
    startTime: entry.startsAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }),
    endTime: entry.endsAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }),
    type: /lab/i.test(`${entry.courseType ?? ""} ${entry.code}`) ? "Lab" : "Theory",
  }));
  return {
    student: { name: "Student", registrationNumber: "Not set", semester: semester?.name ?? "Semester not synchronized" },
    cgpa: 0,
    credits: { earned: 0, required: 0 },
    attendance: { overall: conducted ? Number(((attended / conducted) * 100).toFixed(1)) : 0, attended, total: conducted },
    subjects,
    todaysClasses,
    assignments: [],
    tasks: [],
    goals: [],
    events: [],
  };
}

export async function getAttendance(): Promise<AttendanceItem[]> {
  return mockDashboardData.subjects;
}

export async function getSchedule(): Promise<ClassSession[]> {
  return mockDashboardData.todaysClasses;
}

export async function getAssignments(userId?: string): Promise<AssignmentItem[]> {
  if (!userId) return mockDashboardData.assignments;
  const records = await getDashboardAssignments(userId);
  const now = Date.now();
  return records.map(item => {
    const daysUntilDue = item.dueAt ? (item.dueAt.getTime() - now) / 86_400_000 : Number.POSITIVE_INFINITY;
    return {
      id: item.id,
      title: item.title,
      courseCode: item.course?.code ?? (item.source === DataSource.USER ? "PERSONAL" : "VTOP"),
      courseName: item.course?.name ?? (item.source === DataSource.USER ? "Personal assignment" : "University assignment"),
      dueDate: item.dueAt?.toISOString().slice(0, 10) ?? "",
      dueLabel: item.dueAt ? `Due ${item.dueAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}` : "No due date",
      status: item.status === "SUBMITTED" || item.status === "GRADED" ? "submitted" as const : item.status === "OVERDUE" || daysUntilDue < 0 ? "overdue" as const : "upcoming" as const,
      priority: daysUntilDue <= 3 ? "high" as const : daysUntilDue <= 7 ? "medium" as const : "low" as const,
    };
  });
}

const getDashboardAssignments = cachedJson(
  "dashboard-assignments-v1",
  [CACHE_TAGS.academic, CACHE_TAGS.userData, CACHE_TAGS.calendar],
  (userId: string) => prisma.assignment.findMany({ where: { userId }, include: { course: true }, orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }], take: 6 }),
);

export async function getGrades(userId?: string): Promise<GradeItem[]> {
  if (!userId) return mockGrades;
  const grades = await prisma.grade.findMany({
    where: { userId, source: DataSource.VTOP, grade: { not: null } },
    orderBy: [{ semester: { year: "desc" } }, { courseCode: "asc" }],
  });
  return grades.flatMap(item => {
    const grade = item.grade?.trim().toUpperCase();
    const definition = gradeScaleEntry(grade);
    const points = item.gradePoint === null ? (definition?.gpaBearing ? definition.points : undefined) : Number(item.gradePoint);
    if (!grade || points === undefined) return [];
    return [{
      courseCode: item.courseCode,
      courseName: item.courseTitle,
      credits: item.credits === null ? 0 : Number(item.credits),
      grade,
      points,
    }];
  });
}
