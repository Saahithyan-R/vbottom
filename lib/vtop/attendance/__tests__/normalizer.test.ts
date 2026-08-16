import { describe, expect, it } from "vitest";
import { normalizeAttendanceResponse } from "../normalizer";

const course = (overrides: Record<string, unknown> = {}) => ({
  courseCode: "CSE1001",
  courseTitle: "Problem Solving and Programming",
  courseType: "Theory",
  slotName: "A1",
  faculty: "Dr. Ada Lovelace",
  attendedClasses: "8",
  totalClasses: "10",
  attendancePercentage: "79.25%",
  classId: "CLS-101",
  credits: "2.0",
  slotVenue: "SJT-101",
  category: "Programme Core",
  viewLink: [
    { date: "14/08/2026", status: "Present" },
    { date: "2026-08-15", status: "Absent" },
    { date: "15-08-2026", status: "OD" },
  ],
  ...overrides,
});

const response = (attendance: unknown[]) => ({
  attRes: {
    semester: { semesterId: "SM-2026-FALL", semesterName: "Fall Semester 2026-27" },
    attendance,
  },
});

describe("normalizeAttendanceResponse", () => {
  it("normalizes a successful response and computes percentage from class counts", () => {
    const result = normalizeAttendanceResponse(response([course()]));

    expect(result.semesterId).toBe("SM-2026-FALL");
    expect(result.semesterName).toBe("Fall Semester 2026-27");
    expect(result.courses).toHaveLength(1);
    expect(result.courses[0]).toMatchObject({
      externalId: "CLS-101",
      courseCode: "CSE1001",
      attendedClasses: 8,
      totalClasses: 10,
      attendancePercentage: 80,
      providerPercentage: 79.25,
      credits: 2,
    });
  });

  it("normalizes multiple courses", () => {
    const result = normalizeAttendanceResponse(response([
      course(),
      course({ classId: "CLS-102", courseCode: "MAT1001", courseTitle: "Calculus", slotName: "B1" }),
    ]));

    expect(result.courses.map(({ courseCode }) => courseCode)).toEqual(["CSE1001", "MAT1001"]);
  });

  it("normalizes attendance history and creates deterministic unique record keys", () => {
    const result = normalizeAttendanceResponse(response([
      course({
        viewLink: [
          { date: "14/08/2026", status: "Present" },
          { date: "14/08/2026", status: "Present" },
          { date: "2026-08-15", status: "Absent" },
          { date: "16-08-2026", status: "Cancelled" },
          { date: "17-Aug-2026", status: "Present" },
        ],
      }),
    ]));

    expect(result.courses[0].records.map(({ externalId, status }) => ({ externalId, status }))).toEqual([
      { externalId: "2026-08-14:PRESENT:1", status: "PRESENT" },
      { externalId: "2026-08-14:PRESENT:2", status: "PRESENT" },
      { externalId: "2026-08-15:ABSENT:1", status: "ABSENT" },
      { externalId: "2026-08-16:CANCELLED:1", status: "CANCELLED" },
      { externalId: "2026-08-17:PRESENT:1", status: "PRESENT" },
    ]);
  });

  it("accepts null optional fields without inventing values", () => {
    const result = normalizeAttendanceResponse(response([
      course({ faculty: null, courseType: null, slotName: null, credits: null, slotVenue: null, category: null, viewLink: null }),
    ]));

    expect(result.courses[0]).toMatchObject({ records: [] });
    expect(result.courses[0].faculty).toBeUndefined();
    expect(result.courses[0].credits).toBeUndefined();
    expect(result.courses[0].venue).toBeUndefined();
  });

  it("skips empty and placeholder course records", () => {
    const result = normalizeAttendanceResponse(response([
      null,
      {},
      { courseCode: "-", courseTitle: "-" },
      { courseCode: "CSE0000", courseTitle: null },
      course(),
    ]));

    expect(result.courses).toHaveLength(1);
    expect(result.courses[0].courseCode).toBe("CSE1001");
  });

  it("rejects an invalid provider response", () => {
    expect(() => normalizeAttendanceResponse({ attRes: { attendance: "not-an-array" } })).toThrowError(
      expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }),
    );
    expect(() => normalizeAttendanceResponse({ status: "ok" })).toThrowError(
      expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }),
    );
  });

  it("normalizes numeric strings without rounding away exact counts", () => {
    const result = normalizeAttendanceResponse(response([
      course({ classId: "ONE", attendedClasses: "1,250", totalClasses: "1,500", attendancePercentage: "1%", credits: "3.5" }),
    ]));

    expect(result.courses[0]).toMatchObject({ attendedClasses: 1250, totalClasses: 1500, attendancePercentage: 83.33, credits: 3.5 });
  });

  it("rejects missing or malformed counts instead of converting them to zero", () => {
    expect(() => normalizeAttendanceResponse(response([course({ attendedClasses: "invalid" })]))).toThrowError(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
    expect(() => normalizeAttendanceResponse(response([course({ totalClasses: null })]))).toThrowError(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
    expect(() => normalizeAttendanceResponse(response([course({ attendedClasses: "11", totalClasses: "10" })]))).toThrowError(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
  });

  it("rejects malformed attendance history rather than dropping it", () => {
    expect(() => normalizeAttendanceResponse(response([course({ viewLink: [{ date: "31/02/2026", status: "Present" }] })]))).toThrowError(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
    expect(() => normalizeAttendanceResponse(response([course({ viewLink: [{ date: "17/08/2026", status: "unknown" }] })]))).toThrowError(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
  });
});
