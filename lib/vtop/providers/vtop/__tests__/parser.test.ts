import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { normalizeAttendanceResponse } from "../../../attendance/normalizer";
import { normalizeGradesResponse } from "../../../grades/normalizer";
import { buildCalendarAwareSchedule, fetchDirectSchedule } from "../schedule";
import { parseAttendanceDetailHtml, parseAttendanceHtml, parseCalendarHtml, parseGradeHistoryHtml, parseGradesHtml, parseTimetableHtml, parseWeeklyTimetableHtml } from "../parser";

function fixture(name: string) {
  return readFileSync(new URL(`../../../../../test/fixtures/${name}`, import.meta.url), "utf8");
}

describe("sanitized direct VTOP HTML parsers", () => {
  it("parses and normalizes attendance summary and history without exposing HTML", () => {
    const parsed = parseAttendanceHtml(fixture("vtop-attendance.sanitized.html"));
    const details = parseAttendanceDetailHtml(fixture("vtop-attendance-detail.sanitized.html"));
    const normalized = normalizeAttendanceResponse({ attRes: { semester: "CH20262701", attendance: [{ ...parsed[0], viewLink: details }] } }, "CH20262701");
    expect(parsed[0]).toMatchObject({ courseCode: "CSE1001(T)", attendedClasses: 18, totalClasses: 20, detailClassId: "CLASS-1" });
    expect(normalized.courses[0]).toMatchObject({ attendancePercentage: 90 });
    expect(normalized.courses[0].records).toHaveLength(2);
  });

  it("parses the reviewed timetable course/slot table but does not invent dated classes", () => {
    expect(parseTimetableHtml(fixture("vtop-timetable.sanitized.html"))).toEqual([{
      courseCode: "CSE1001(T)", courseTitle: "Problem Solving", credits: "3", category: "Programme Core",
      classId: "CLASS-1", slotVenue: "A1 - AB1 - 101", faculty: "Sanitized Faculty",
    }]);
  });

  it("parses provider weekday/time cells and merges contiguous lab periods", () => {
    expect(parseWeeklyTimetableHtml(fixture("vtop-weekly-timetable.sanitized.html"))).toEqual([
      { dayOfWeek: 1, startTime: "08:55", endTime: "09:45", slotName: "A2", courseId: "CLASS-T", courseCode: "CSE1001(T)", courseTitle: "Problem Solving", venue: "AB1-101", faculty: "Sanitized Faculty T", courseType: "Theory" },
      { dayOfWeek: 1, startTime: "08:00", endTime: "09:40", slotName: "L1+L2", courseId: "CLASS-L", courseCode: "CSE1002(L)", courseTitle: "Programming Lab", venue: "AB1-201", faculty: "Sanitized Faculty L", courseType: "Lab" },
    ]);
  });

  it("parses and normalizes official per-semester grades without deriving missing CGPA", () => {
    const parsed = parseGradesHtml(fixture("vtop-grades.sanitized.html"));
    const normalized = normalizeGradesResponse({ marksRes: { courses: [], cgpa: {}, semesters: [{ semesterId: "CH20262701", semesterName: "CH20262701", sgpa: parsed.sgpa, courses: parsed.grades.map(grade => ({ semesterId: "CH20262701", courseId: grade.courseId, externalId: grade.courseId, courseCode: grade.courseCode, courseTitle: grade.courseTitle, grade: grade.grade })) }] } });
    expect(parsed).toMatchObject({ sgpa: "8.75", grades: [{ courseCode: "CSE1001", grade: "A" }] });
    expect(normalized.summary.cgpa).toBeUndefined();
    expect(normalized.semesters[0]).toMatchObject({ sgpa: 8.75, grades: [{ grade: "A" }] });
  });

  it("parses provider-authoritative cumulative results and groups grade history", () => {
    const parsed = parseGradeHistoryHtml(fixture("vtop-grade-history.sanitized.html"));
    expect(parsed.summary).toEqual({ creditsRequired: "160", creditsEarned: "45", cgpa: "8.82" });
    expect(parsed.semesters).toEqual([{ examMonth: "May 2026", grades: [
      expect.objectContaining({ courseCode: "CSE1001", courseTitle: "Problem Solving", credits: "3", grade: "A" }),
      expect.objectContaining({ courseCode: "MAT1001", courseTitle: "Calculus", credits: "4", grade: "S" }),
    ] }]);
  });

  it("parses academic-calendar cells into dated provider events", () => {
    const parsed = parseCalendarHtml(fixture("vtop-calendar.sanitized.html"));
    expect(parsed.month).toBe("AUGUST 2026");
    expect(parsed.events).toEqual([
      { title: "Independence Day (General)", date: "2026-08-15", category: "General", eventType: "OTHER" },
      { title: "CAT 1 Examination", date: "2026-08-19", category: undefined, eventType: "CAT_1" },
    ]);
  });

  it("classifies CAT 2, FAT, and explicit holidays without inventing dates", () => {
    const parsed = parseCalendarHtml('<h4>SEPTEMBER 2026</h4><table class="calendar-table"><tbody><tr><td><span>2</span><span>CAT-II Examination</span></td><td><span>10</span><span>FAT begins</span></td><td><span>18</span><span>Holiday</span></td></tr></tbody></table>');
    expect(parsed.events.map(event => ({ date: event.date, type: event.eventType }))).toEqual([
      { date: "2026-09-02", type: "CAT_2" },
      { date: "2026-09-10", type: "FAT" },
      { date: "2026-09-18", type: "HOLIDAY" },
    ]);
  });

  it("maps instructional dates and day-order overrides onto the weekly timetable", () => {
    const weekly = parseWeeklyTimetableHtml(fixture("vtop-weekly-timetable.sanitized.html"));
    const schedule = buildCalendarAwareSchedule(weekly, [
      { title: "Instructional Day", startsAt: "2026-08-17", eventType: "OTHER" },
      { title: "Instructional Day", startsAt: "2026-08-22", eventType: "OTHER" },
      { title: "(Instructional Day - Monday Day Order)", startsAt: "2026-08-22", eventType: "OTHER" },
      { title: "Instructional Day", startsAt: "2026-08-24", eventType: "OTHER" },
      { title: "Holiday", startsAt: "2026-08-24", eventType: "HOLIDAY" },
      { title: "No Instructional Day", startsAt: "2026-08-31", eventType: "OTHER" },
    ]);
    expect(schedule).toHaveLength(4);
    expect(schedule.map(entry => [entry.date, entry.courseCode])).toEqual([
      ["2026-08-17", "CSE1002(L)"],
      ["2026-08-17", "CSE1001(T)"],
      ["2026-08-22", "CSE1002(L)"],
      ["2026-08-22", "CSE1001(T)"],
    ]);
  });

  it("stops each class type after its calendar last-instructional-day", () => {
    const weekly = parseWeeklyTimetableHtml(fixture("vtop-weekly-timetable.sanitized.html"));
    const schedule = buildCalendarAwareSchedule(weekly, [
      { title: "Instructional Day", startsAt: "2026-10-19" },
      { title: "(Working Day / LID for LAB courses)", startsAt: "2026-10-19" },
      { title: "Instructional Day", startsAt: "2026-10-26" },
      { title: "Instructional Day", startsAt: "2026-11-02" },
      { title: "(Working Day / LID for Theory Classes)", startsAt: "2026-11-02" },
      { title: "Instructional Day", startsAt: "2026-11-09" },
    ]);
    expect(schedule.map(entry => [entry.date, entry.courseType])).toEqual([
      ["2026-10-19", "Lab"],
      ["2026-10-19", "Theory"],
      ["2026-10-26", "Theory"],
      ["2026-11-02", "Theory"],
    ]);
  });

  it("loads the timetable and academic calendar through the direct provider", async () => {
    const paths: string[] = [];
    const fetchMock = async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      paths.push(path);
      if (path === "/vtop/processViewTimeTable") return new Response(fixture("vtop-weekly-timetable.sanitized.html"), { headers: { "content-type": "text/html" } });
      const body = String(init?.body ?? "");
      const month = body.match(/calDate=01-([A-Z]{3})-2026/)?.[1] ?? "JUL";
      const monthName = ({ JUL: "JULY", AUG: "AUGUST", SEP: "SEPTEMBER", OCT: "OCTOBER", NOV: "NOVEMBER" } as const)[month as "JUL" | "AUG" | "SEP" | "OCT" | "NOV"];
      const event = month === "AUG" ? "<td><span>17</span><span>Instructional Day</span></td>" : "";
      return new Response(`<h4>${monthName} 2026</h4><table class="calendar-table"><tbody><tr>${event}</tr></tbody></table>`, { headers: { "content-type": "text/html" } });
    };
    const result = await fetchDirectSchedule({ authorizedId: "25BCE1225", cookies: "sanitized", csrf: "sanitized", semesterId: "CH20262701", createdAt: new Date(), expiresAt: new Date("2099-01-01") }, undefined, { baseUrl: "https://vtop.example", fetch: fetchMock });
    expect(result.scheduleRes.schedule).toHaveLength(2);
    expect(paths.filter(path => path === "/vtop/processViewCalendar")).toHaveLength(5);
    expect(paths).toContain("/vtop/processViewTimeTable");
  });

  it("fails closed when the VTOP table structure changes", () => {
    expect(() => parseAttendanceHtml("<html><body>unexpected page</body></html>")).toThrow(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
  });

  it("detects login expiry and invalid CSRF responses", () => {
    expect(() => parseAttendanceHtml('<form action="/vtop/login"></form>')).toThrow(expect.objectContaining({ code: "SESSION_EXPIRED" }));
    expect(() => parseAttendanceHtml("<html><body>Invalid CSRF token. Session expired.</body></html>")).toThrow(expect.objectContaining({ code: "SESSION_EXPIRED" }));
  });

  it("rejects malformed attendance counts instead of converting them to zero", () => {
    const malformed = fixture("vtop-attendance.sanitized.html").replace(">18<", ">not-a-number<");
    expect(() => parseAttendanceHtml(malformed)).toThrow(expect.objectContaining({ code: "UNEXPECTED_RESPONSE" }));
  });
});
