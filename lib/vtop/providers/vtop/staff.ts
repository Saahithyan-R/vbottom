import "server-only";
import type { VtopSessionData } from "../../types";
import { VtopIntegrationError } from "../../types";
import { CookieJar, VtopHttpClient } from "./client";
import { parseTimetableHtml } from "./parser";

function facultyIdentity(raw: string) {
  const parts = raw.split(/\s+-\s+/).map(part => part.trim()).filter(Boolean);
  const possibleId = parts.at(-1);
  const hasId = Boolean(possibleId && /^[A-Z0-9._/-]{3,30}$/i.test(possibleId) && /\d/.test(possibleId));
  return { name: (hasId ? parts.slice(0, -1).join(" - ") : raw).trim(), externalId: hasId ? possibleId : undefined };
}

export async function fetchDirectStaff(
  session: VtopSessionData,
  semesterId = session.semesterId,
  options: { baseUrl?: string; fetch?: typeof fetch } = {},
) {
  if (!semesterId) throw new VtopIntegrationError("SEMESTER_UNAVAILABLE");
  const client = new VtopHttpClient(new CookieJar(session.cookies), options);
  const html = await client.html(await client.postForm("/vtop/processViewTimeTable", {
    authorizedID: session.authorizedId,
    semesterSubId: semesterId,
    _csrf: session.csrf,
    x: Date.now().toString(),
  }, "/vtop/academics/common/StudentTimeTableChn", true));
  const grouped = new Map<string, { externalId?: string; name: string; courses: { semesterId: string; courseId?: string; courseCode: string; courseTitle: string }[] }>();
  for (const course of parseTimetableHtml(html)) {
    if (!course.faculty || /^(?:-|--|n\/a|not assigned|faculty)$/i.test(course.faculty)) continue;
    const faculty = facultyIdentity(course.faculty);
    if (!faculty.name) continue;
    const key = (faculty.externalId ?? faculty.name).toUpperCase();
    const person = grouped.get(key) ?? { ...faculty, courses: [] };
    person.courses.push({ semesterId, courseId: course.classId, courseCode: course.courseCode, courseTitle: course.courseTitle });
    grouped.set(key, person);
  }
  return { staffRes: { semester: { semesterId, semesterName: semesterId }, staff: [...grouped.values()] } };
}
