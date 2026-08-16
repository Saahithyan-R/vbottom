import { describe, expect, it } from "vitest";
import { normalizeScheduleResponse } from "../normalizer";

// This shape is a test-only mock of VBottom's interim provider-neutral contract.
const scheduledClass = (overrides: Record<string, unknown> = {}) => ({
  classId: "CLASS-001",
  courseId: "COURSE-001",
  courseCode: "CSE2001",
  courseTitle: "Database Systems",
  date: "2026-08-18",
  startTime: "10:00",
  endTime: "11:00",
  slotName: "A1",
  venue: "AB3-105",
  faculty: "Dr. Grace Hopper",
  courseType: "Theory",
  ...overrides,
});

const response = (schedule: unknown[]) => ({
  scheduleRes: {
    semester: { semesterId: "SM-2026-FALL", semesterName: "Fall Semester 2026-27" },
    schedule,
  },
});

describe("normalizeScheduleResponse", () => {
  it("normalizes a successful class and preserves provider identifiers", () => {
    const result = normalizeScheduleResponse(response([scheduledClass()]));
    expect(result).toMatchObject({ semesterId: "SM-2026-FALL", semesterName: "Fall Semester 2026-27" });
    expect(result.entries[0]).toMatchObject({
      providerId: "CLASS-001",
      identityKey: "provider:CLASS-001",
      courseExternalId: "COURSE-001",
      courseCode: "CSE2001",
      courseTitle: "Database Systems",
      date: "2026-08-18",
      slot: "A1",
      venue: "AB3-105",
      faculty: "Dr. Grace Hopper",
    });
  });

  it("normalizes multiple classes", () => {
    const result = normalizeScheduleResponse(response([
      scheduledClass(),
      scheduledClass({ classId: "CLASS-002", courseId: "COURSE-002", courseCode: "MAT2001", courseTitle: "Probability", startTime: "11:00", endTime: "12:00" }),
    ]));
    expect(result.entries.map(entry => entry.courseCode)).toEqual(["CSE2001", "MAT2001"]);
  });

  it("preserves classes across multiple dates", () => {
    const result = normalizeScheduleResponse(response([
      scheduledClass(),
      scheduledClass({ classId: "CLASS-002", date: "19/08/2026" }),
      scheduledClass({ classId: "CLASS-003", date: "20-08-2026" }),
    ]));
    expect(result.entries.map(entry => entry.date)).toEqual(["2026-08-18", "2026-08-19", "2026-08-20"]);
  });

  it("accepts absent optional venue, faculty, slot, type, and provider IDs", () => {
    const result = normalizeScheduleResponse(response([scheduledClass({ classId: null, courseId: null, venue: null, faculty: null, slotName: null, courseType: null })]));
    const entry = result.entries[0];
    expect(entry.providerId).toBeUndefined();
    expect(entry.venue).toBeUndefined();
    expect(entry.faculty).toBeUndefined();
    expect(entry.identityKey).toMatch(/^natural:[a-f0-9]{64}$/);
  });

  it("rejects invalid response and class shapes strictly", () => {
    expect(() => normalizeScheduleResponse({ scheduleRes: { schedule: "invalid" } })).toThrowError(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
    expect(() => normalizeScheduleResponse(response([scheduledClass({ endTime: null })]))).toThrowError(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
    expect(() => normalizeScheduleResponse(response([{ ...scheduledClass(), inventedField: "not-in-contract" }]))).toThrowError(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
  });

  it("accepts an empty schedule", () => {
    expect(normalizeScheduleResponse(response([])).entries).toEqual([]);
  });

  it("normalizes Indian dates and 12/24-hour times into exact instants", () => {
    const result = normalizeScheduleResponse(response([
      scheduledClass({ date: "18/08/2026", startTime: "1:05 PM", endTime: "14:10:00" }),
    ]));
    expect(result.entries[0].startsAt.toISOString()).toBe("2026-08-18T07:35:00.000Z");
    expect(result.entries[0].endsAt.toISOString()).toBe("2026-08-18T08:40:00.000Z");
  });

  it("rejects impossible dates, invalid times, and non-positive durations", () => {
    expect(() => normalizeScheduleResponse(response([scheduledClass({ date: "31/02/2026" })]))).toThrowError(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
    expect(() => normalizeScheduleResponse(response([scheduledClass({ startTime: "25:00" })]))).toThrowError(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
    expect(() => normalizeScheduleResponse(response([scheduledClass({ startTime: "11:00", endTime: "10:00" })]))).toThrowError(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
  });

  it("derives a stable internal key when the provider omits a class ID", () => {
    const raw = response([scheduledClass({ classId: null })]);
    const first = normalizeScheduleResponse(raw).entries[0].identityKey;
    const second = normalizeScheduleResponse(raw).entries[0].identityKey;
    expect(first).toBe(second);
  });
});
