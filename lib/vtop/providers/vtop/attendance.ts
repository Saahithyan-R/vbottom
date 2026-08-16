import "server-only";
import type { VtopSessionData } from "../../types";
import { VtopIntegrationError } from "../../types";
import { CookieJar, VtopHttpClient } from "./client";
import { parseAttendanceDetailHtml, parseAttendanceHtml, parseTimetableHtml } from "./parser";

function requiredSemester(session: VtopSessionData) {
  if (!session.semesterId) throw new VtopIntegrationError("SEMESTER_UNAVAILABLE");
  return session.semesterId;
}

function venue(value?: string) {
  const matches = value?.replace(/\s+/g, " ").match(/[A-Z]+\d*\s*-\s*\d+\s*[A-Z]?/g);
  return matches?.at(-1) ?? value;
}

export async function fetchDirectAttendance(
  session: VtopSessionData,
  options: { baseUrl?: string; fetch?: typeof fetch } = {},
) {
  const semesterId = requiredSemester(session);
  const client = new VtopHttpClient(new CookieJar(session.cookies), options);
  const baseFields = {
    authorizedID: session.authorizedId,
    semesterSubId: semesterId,
    _csrf: session.csrf,
    x: Date.now().toString(),
  };
  const [attendanceHtml, timetableHtml] = await Promise.all([
    client.postForm("/vtop/processViewStudentAttendance", baseFields, "/vtop/open/page", true).then(response => client.html(response)),
    client.postForm("/vtop/processViewTimeTable", baseFields, "/vtop/open/page", true).then(response => client.html(response)),
  ]);
  const attendance = parseAttendanceHtml(attendanceHtml);
  const timetable = parseTimetableHtml(timetableHtml);
  const timetableByClass = new Map(timetable.filter(item => item.classId).map(item => [item.classId!, item]));
  const timetableByCode = new Map(timetable.map(item => [item.courseCode, item]));

  const detailed = await Promise.all(attendance.map(async course => {
    const timetableCourse = course.classId
      ? timetableByClass.get(course.classId) ?? timetableByCode.get(course.courseCode)
      : timetableByCode.get(course.courseCode);
    const history = course.detailClassId && course.slotName
      ? parseAttendanceDetailHtml(await client.html(await client.postForm("/vtop/processViewAttendanceDetail", {
          _csrf: session.csrf,
          authorizedID: session.authorizedId,
          x: Date.now().toString(),
          classId: course.detailClassId,
          slotName: course.slotName,
        }, undefined, true)))
      : [];
    return {
      courseCode: course.courseCode,
      courseTitle: course.courseTitle,
      courseType: course.courseType,
      slotName: course.slotName,
      faculty: course.faculty ?? timetableCourse?.faculty,
      attendedClasses: course.attendedClasses,
      totalClasses: course.totalClasses,
      attendancePercentage: course.attendancePercentage,
      classId: course.classId ?? timetableCourse?.classId,
      credits: timetableCourse?.credits,
      slotVenue: venue(timetableCourse?.slotVenue),
      category: timetableCourse?.category,
      viewLink: history,
    };
  }));

  return { attRes: { semester: { semesterId, semesterName: semesterId }, attendance: detailed } };
}
