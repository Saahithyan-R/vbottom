import "server-only";
import type { VtopSessionData } from "../../types";
import { VtopIntegrationError } from "../../types";
import { CookieJar, VtopHttpClient } from "./client";
import { parseGradeHistoryHtml, parseGradesHtml } from "./parser";

function historySemesterId(examMonth: string) {
  return `HISTORY-${examMonth.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
}

export async function fetchDirectGrades(
  session: VtopSessionData,
  semesterId = session.semesterId,
  options: { baseUrl?: string; fetch?: typeof fetch } = {},
) {
  if (!semesterId) throw new VtopIntegrationError("SEMESTER_UNAVAILABLE");
  const client = new VtopHttpClient(new CookieJar(session.cookies), options);
  const fields = { authorizedID: session.authorizedId, semesterSubId: semesterId, _csrf: session.csrf, x: Date.now().toString() };
  const [currentHtml, historyHtml] = await Promise.all([
    client.postForm("/vtop/examinations/examGradeView/doStudentGradeView", fields, "/vtop/examinations/examGradeView/StudentGradeView", true).then(response => client.html(response)),
    client.postForm("/vtop/examinations/examGradeView/StudentGradeHistory", fields, "/vtop/examinations/examGradeView/StudentGradeHistory", true).then(response => client.html(response)),
  ]);
  const current = parseGradesHtml(currentHtml);
  const history = parseGradeHistoryHtml(historyHtml);
  const semesters: Array<{
    semesterId: string;
    semesterName: string;
    academicPeriod?: string;
    sgpa?: string;
    courses: Array<{ semesterId: string; externalId: string; courseId?: string; courseCode: string; courseTitle: string; credits?: string; grade?: string }>;
  }> = history.semesters.map(({ examMonth, grades }) => {
    const id = historySemesterId(examMonth);
    return {
      semesterId: id,
      semesterName: examMonth,
      academicPeriod: examMonth,
      courses: grades.map((grade, index) => ({
        semesterId: id,
        externalId: `${id}:${grade.courseCode}:${index}`,
        courseCode: grade.courseCode,
        courseTitle: grade.courseTitle,
        credits: grade.credits,
        grade: grade.grade,
      })),
    };
  });
  if (current.sgpa || current.grades.length) semesters.unshift({
    semesterId,
    semesterName: semesterId,
    academicPeriod: undefined,
    sgpa: current.sgpa,
    courses: current.grades.map(grade => ({
      semesterId,
      externalId: grade.courseId ?? `${semesterId}:${grade.courseCode}`,
      courseId: grade.courseId,
      courseCode: grade.courseCode,
      courseTitle: grade.courseTitle,
      credits: undefined,
      grade: grade.grade,
    })),
  });
  return {
    marksRes: {
      courses: [],
      cgpa: history.summary,
      semesters,
    },
  };
}
