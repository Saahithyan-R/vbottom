import { describe, expect, it } from "vitest";
import { parseIndiaDateTime } from "@/lib/calendar/date-time";
import { attendancePercentage, attendanceStatus, calculateAttendanceScenario, calculateMaximumSkips, canSkipUpcomingClass, classesBeforeMilestone, milestoneBoundary } from "../calculations";

describe("attendance calculation basics", () => {
  it("calculates 26/30 without rounding the source counts", () => expect(attendancePercentage(26, 30)).toBeCloseTo(86.666666, 5));
  it("calculates 30/30", () => expect(attendancePercentage(30, 30)).toBe(100));
  it("calculates 15/20", () => expect(attendancePercentage(15, 20)).toBe(75));
  it("identifies exactly 75% as at the limit", () => expect(attendanceStatus(15, 20, 75)).toBe("AT_LIMIT"));
  it("identifies values below 75%", () => expect(attendanceStatus(14, 20, 75)).toBe("BELOW_THRESHOLD"));
  it("handles zero attended classes", () => expect(attendanceStatus(0, 4, 75)).toBe("BELOW_THRESHOLD"));
  it("handles zero total classes explicitly", () => expect(attendanceStatus(0, 0, 75)).toBe("NO_CLASSES"));
  it("handles a single class", () => expect(attendanceStatus(1, 1, 75)).toBe("SAFE"));
  it("handles very large safe integer counts", () => expect(calculateMaximumSkips({ attendedClasses: 900_000, totalClasses: 1_000_000, minimumAttendancePercent: 75, classesAvailable: 500_000 }).maximumSkips).toBe(200_000));
});

describe("maximum skips", () => {
  it("calculates multiple skips using exact scaled integer arithmetic", () => expect(calculateMaximumSkips({ attendedClasses: 26, totalClasses: 30, minimumAttendancePercent: 75, classesAvailable: 10 }).maximumSkips).toBe(4));
  it("returns zero when no class can be skipped", () => expect(calculateMaximumSkips({ attendedClasses: 16, totalClasses: 21, minimumAttendancePercent: 75, classesAvailable: 5 }).maximumSkips).toBe(0));
  it("allows all available classes when the mathematical limit is higher", () => expect(calculateMaximumSkips({ attendedClasses: 30, totalClasses: 30, minimumAttendancePercent: 75, classesAvailable: 4 }).maximumSkips).toBe(4));
  it("returns zero exactly at threshold", () => expect(calculateMaximumSkips({ attendedClasses: 15, totalClasses: 20, minimumAttendancePercent: 75, classesAvailable: 4 })).toMatchObject({ maximumSkips: 0, status: "AT_LIMIT" }));
  it("returns zero below threshold rather than a negative number", () => expect(calculateMaximumSkips({ attendedClasses: 14, totalClasses: 20, minimumAttendancePercent: 75, classesAvailable: 4 })).toMatchObject({ maximumSkips: 0, status: "BELOW_THRESHOLD" }));
  it("caps maximum skips at available future classes", () => expect(calculateMaximumSkips({ attendedClasses: 90, totalClasses: 100, minimumAttendancePercent: 75, classesAvailable: 2 }).maximumSkips).toBe(2));
  it("reports the one-more-skip percentage when another class exists", () => expect(calculateMaximumSkips({ attendedClasses: 26, totalClasses: 30, minimumAttendancePercent: 75, classesAvailable: 10 }).attendanceIfOneMoreSkipped).toBeCloseTo(74.2857, 3));
  it("returns no one-more scenario after all available classes", () => expect(calculateMaximumSkips({ attendedClasses: 30, totalClasses: 30, minimumAttendancePercent: 75, classesAvailable: 4 }).attendanceIfOneMoreSkipped).toBeUndefined());
});

describe("attendance scenarios", () => {
  it("projects attending all future classes", () => expect(calculateAttendanceScenario({ attendedClasses: 15, totalClasses: 20, futureClasses: 5, skippedClasses: 0 })).toMatchObject({ newAttended: 20, newTotal: 25, newPercentage: 80 }));
  it("projects skipping all future classes", () => expect(calculateAttendanceScenario({ attendedClasses: 15, totalClasses: 20, futureClasses: 5, skippedClasses: 5 })).toMatchObject({ newAttended: 15, newTotal: 25, newPercentage: 60 }));
  it("projects skipping one class", () => expect(calculateAttendanceScenario({ attendedClasses: 15, totalClasses: 20, futureClasses: 1, skippedClasses: 1 }).newPercentage).toBeCloseTo(71.4285, 3));
  it("projects skipping multiple classes", () => expect(calculateAttendanceScenario({ attendedClasses: 26, totalClasses: 30, futureClasses: 8, skippedClasses: 3 })).toMatchObject({ newAttended: 31, newTotal: 38 }));
  it("projects attending some and skipping some", () => expect(calculateAttendanceScenario({ attendedClasses: 8, totalClasses: 10, futureClasses: 4, skippedClasses: 2 })).toMatchObject({ attendedFutureClasses: 2, newAttended: 10, newTotal: 14 }));
  it("answers whether one selected class is safe to skip", () => expect(canSkipUpcomingClass({ attendedClasses: 26, totalClasses: 30, minimumAttendancePercent: 75 })).toMatchObject({ safe: true, status: "SAFE" }));
  it("warns when one selected class crosses the threshold", () => expect(canSkipUpcomingClass({ attendedClasses: 16, totalClasses: 21, minimumAttendancePercent: 75 })).toMatchObject({ safe: false, status: "BELOW_THRESHOLD" }));
});

describe("milestone boundaries", () => {
  const from = parseIndiaDateTime("2026-08-18", "08:00");
  const timed = { startsAt: parseIndiaDateTime("2026-08-20", "10:00"), allDay: false };
  const classes = [
    { id: "before", courseId: "course-1", startsAt: parseIndiaDateTime("2026-08-20", "09:59") },
    { id: "exact", courseId: "course-1", startsAt: parseIndiaDateTime("2026-08-20", "10:00") },
    { id: "after", courseId: "course-1", startsAt: parseIndiaDateTime("2026-08-20", "10:01") },
  ];
  it.each(["CAT 1", "CAT 2", "FAT"])("counts classes before %s", () => expect(classesBeforeMilestone(classes, timed, from).map(item => item.id)).toEqual(["before"]));
  it("handles a missing milestone at the service layer by not invoking the boundary helper", () => expect(classesBeforeMilestone(classes, timed, new Date(timed.startsAt))).toEqual([]));
  it("excludes a class exactly at the milestone boundary", () => expect(classesBeforeMilestone(classes, timed, from).some(item => item.id === "exact")).toBe(false));
  it("includes a class immediately before the milestone", () => expect(classesBeforeMilestone(classes, timed, from).some(item => item.id === "before")).toBe(true));
  it("excludes a class immediately after the milestone", () => expect(classesBeforeMilestone(classes, timed, from).some(item => item.id === "after")).toBe(false));
  it("uses India start-of-date for an all-day milestone", () => expect(milestoneBoundary({ startsAt: new Date("2026-08-20T00:00:00.000Z"), allDay: true }).toISOString()).toBe("2026-08-19T18:30:00.000Z"));
  it("keeps multiple milestone boundaries independent", () => expect(classesBeforeMilestone(classes, { startsAt: parseIndiaDateTime("2026-08-21", "10:00"), allDay: false }, from)).toHaveLength(3));
  it("deduplicates scheduled classes by database ID", () => expect(classesBeforeMilestone([classes[0], { ...classes[0] }], timed, from)).toHaveLength(1));
});

describe("invalid inputs", () => {
  it.each([
    () => attendancePercentage(-1, 2),
    () => attendancePercentage(3, 2),
    () => calculateMaximumSkips({ attendedClasses: 1, totalClasses: 2, minimumAttendancePercent: -1, classesAvailable: 2 }),
    () => calculateMaximumSkips({ attendedClasses: 1, totalClasses: 2, minimumAttendancePercent: 101, classesAvailable: 2 }),
    () => calculateAttendanceScenario({ attendedClasses: 1, totalClasses: 2, futureClasses: 1, skippedClasses: 2 }),
    () => classesBeforeMilestone([{ id: "bad", courseId: "course", startsAt: new Date("bad") }], { startsAt: new Date(), allDay: false }, new Date()),
    () => classesBeforeMilestone([], { startsAt: new Date("bad"), allDay: false }, new Date()),
  ])("rejects invalid planner data", operation => expect(operation).toThrow());
});
