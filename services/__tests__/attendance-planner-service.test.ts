import { describe, expect, it } from "vitest";
import { parseIndiaDateTime } from "@/lib/calendar/date-time";
import { getAttendancePlannerDataWithRepository, type AttendancePlannerRepository, type PlannerRepositoryData } from "../attendance-planner-service";

const now = parseIndiaDateTime("2026-08-18", "08:00");
const baseData = (): PlannerRepositoryData => ({
  courses: [
    { id: "theory", semesterId: "semester-1", code: "CSE2001", title: "Database Systems", courseType: "Theory", attended: 26, total: 30, syncedAt: new Date("2026-08-17T12:00:00Z") },
    { id: "lab", semesterId: "semester-1", code: "CSE2001", title: "Database Systems Lab", courseType: "Lab", attended: 15, total: 20, syncedAt: new Date("2026-08-17T12:00:00Z") },
  ],
  classes: [
    { id: "theory-1", courseId: "theory", startsAt: parseIndiaDateTime("2026-08-19", "09:00"), endsAt: parseIndiaDateTime("2026-08-19", "09:50"), syncedAt: new Date("2026-08-17T13:00:00Z") },
    { id: "theory-2", courseId: "theory", startsAt: parseIndiaDateTime("2026-08-21", "09:00"), endsAt: parseIndiaDateTime("2026-08-21", "09:50"), syncedAt: new Date("2026-08-17T13:00:00Z") },
    { id: "lab-1", courseId: "lab", startsAt: parseIndiaDateTime("2026-08-19", "14:00"), endsAt: parseIndiaDateTime("2026-08-19", "15:40"), syncedAt: new Date("2026-08-17T13:00:00Z") },
  ],
  milestones: [
    { id: "cat1", semesterId: "semester-1", kind: "CAT_1", title: "CAT 1", startsAt: parseIndiaDateTime("2026-08-20", "10:00"), allDay: false, syncedAt: new Date("2026-08-17T14:00:00Z") },
    { id: "cat2", semesterId: "semester-1", kind: "CAT_2", title: "CAT 2", startsAt: parseIndiaDateTime("2026-09-20", "10:00"), allDay: false, syncedAt: new Date("2026-08-17T14:00:00Z") },
    { id: "fat", semesterId: "semester-1", kind: "FAT", title: "FAT", startsAt: new Date("2026-11-20T00:00:00Z"), allDay: true, syncedAt: new Date("2026-08-17T14:00:00Z") },
  ],
});
const repository = (load: (userId: string) => PlannerRepositoryData): AttendancePlannerRepository => ({ load: async userId => load(userId) });

describe("attendance planner data service", () => {
  it("keeps course calculations isolated", async () => {
    const result = await getAttendancePlannerDataWithRepository("user-1", { minimumAttendancePercent: 75 }, now, repository(() => baseData()));
    expect(result.courses.find(course => course.id === "theory")?.milestones[0]).toMatchObject({ classesRemaining: 1 });
    expect(result.courses.find(course => course.id === "lab")?.milestones[0]).toMatchObject({ classesRemaining: 1 });
  });
  it("keeps theory and lab records separate despite matching course codes", async () => {
    const result = await getAttendancePlannerDataWithRepository("user-1", { minimumAttendancePercent: 75 }, now, repository(() => baseData()));
    expect(result.courses.map(course => `${course.code}:${course.courseType}:${course.total}`)).toEqual(["CSE2001:Theory:30", "CSE2001:Lab:20"]);
  });
  it("passes only the authenticated user's ID to its repository", async () => {
    const seen: string[] = [];
    await getAttendancePlannerDataWithRepository("user-2", { minimumAttendancePercent: 75 }, now, repository(userId => { seen.push(userId); return userId === "user-2" ? baseData() : { courses: [], classes: [], milestones: [] }; }));
    expect(seen).toEqual(["user-2"]);
  });
  it("returns unavailable milestones without invented dates", async () => {
    const data = baseData(); data.milestones = [];
    const result = await getAttendancePlannerDataWithRepository("user-1", { minimumAttendancePercent: 75 }, now, repository(() => data));
    expect(result.hasMilestones).toBe(false);
    expect(result.courses[0].milestones.every(item => item.available === false)).toBe(true);
  });
  it("reports missing attendance and schedule explicitly", async () => {
    const result = await getAttendancePlannerDataWithRepository("user-1", { minimumAttendancePercent: 75 }, now, repository(() => ({ courses: [], classes: [], milestones: [] })));
    expect(result).toMatchObject({ courses: [], hasSchedule: false, hasMilestones: false, safeCourses: 0 });
  });
  it("deduplicates upcoming schedule records without mutating them", async () => {
    const data = baseData(); const duplicate = { ...data.classes[0] }; data.classes.push(duplicate);
    const before = structuredClone(data);
    const result = await getAttendancePlannerDataWithRepository("user-1", { minimumAttendancePercent: 75 }, now, repository(() => data));
    expect(result.courses.find(course => course.id === "theory")?.upcomingClasses).toHaveLength(2);
    expect(data).toEqual(before);
  });
  it("returns existing freshness timestamps instead of adding metadata", async () => {
    const result = await getAttendancePlannerDataWithRepository("user-1", { minimumAttendancePercent: 75 }, now, repository(() => baseData()));
    expect(result.freshness).toEqual({ attendance: new Date("2026-08-17T12:00:00Z"), schedule: new Date("2026-08-17T13:00:00Z"), academicCalendar: new Date("2026-08-17T14:00:00Z") });
  });
});
