import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";
import { VtopIntegrationError } from "../../types";
import type {
  ParsedAttendanceCourse,
  ParsedCalendarEvent,
  ParsedGradeCourse,
  ParsedGradeHistory,
  ParsedHistoricalGradeCourse,
  ParsedLoginPage,
  ParsedTimetableCourse,
  ParsedWeeklyTimetableEntry,
} from "./types";

const safeStudentId = /^[A-Z0-9][A-Z0-9._-]{3,49}$/i;
const safeSemesterId = /^[A-Z0-9_-]{4,50}$/i;

function unexpected(): never {
  throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
}

function clean(value: string | undefined) {
  return value?.replace(/\s+/g, " ").trim() || undefined;
}

function csrfFrom($: cheerio.CheerioAPI) {
  return clean($('input[name="_csrf"]').first().attr("value"));
}

function assertNotLoginPage($: cheerio.CheerioAPI) {
  const text = $.text();
  if (
    $('form[action="/vtop/login"]').length
    || $("#vtopLoginForm").length
    || /session\s+(?:has\s+)?expired|invalid\s+(?:csrf|session)|csrf[\s\S]{0,40}(?:invalid|expired)|not\s+authorized/i.test(text)
  ) {
    throw new VtopIntegrationError("SESSION_EXPIRED");
  }
}

export function parseSetupHtml(html: string) {
  const csrf = csrfFrom(cheerio.load(html));
  if (!csrf) throw new VtopIntegrationError("MISSING_CSRF");
  return csrf;
}

export function parseCaptchaFragment(html: string) {
  const image = clean(cheerio.load(html)("img").first().attr("src"));
  if (!image || !/^data:image\/(?:jpeg|png);base64,[a-z0-9+/=]+$/i.test(image) || image.length > 1_500_000) {
    unexpected();
  }
  return image;
}

export function parseLoginHtml(html: string): ParsedLoginPage {
  const $ = cheerio.load(html);
  const form = $('form[action="/vtop/login"]');
  if (!form.length || !form.find('input[name="username"]').length || !form.find('input[name="password"]').length) unexpected();
  const csrf = csrfFrom($);
  if (!csrf) throw new VtopIntegrationError("MISSING_CSRF");

  const script = $("script").text();
  if (/captchaType\s*=\s*2\b/.test(script)) throw new VtopIntegrationError("CAPTCHA_UNSUPPORTED");
  const image = clean($("#captchaBlock img").first().attr("src"));
  return { csrf, captchaImage: image ? parseCaptchaFragment(`<img src="${image}">`) : undefined };
}

export function parseAuthenticationHtml(html: string) {
  if (/invalid\s*captcha/i.test(html)) throw new VtopIntegrationError("INVALID_CAPTCHA");
  if (/invalid\s*(?:user\s*name|login\s*id|user\s*id)\s*\/\s*password/i.test(html)) {
    throw new VtopIntegrationError("INVALID_CREDENTIALS");
  }
  if (/password[\s\S]{0,80}(?:expired|change)/i.test(html)) throw new VtopIntegrationError("AUTHENTICATION_FAILED");

  const $ = cheerio.load(html);
  const authorizedId = clean(
    $("#authorizedID").first().attr("value")
      ?? $('input[name="authorizedid"], input[name="authorizedID"]').first().attr("value"),
  );
  if (!authorizedId) {
    if ($('form[action="/vtop/login"]').length || $("#vtopLoginForm").length) throw new VtopIntegrationError("INVALID_CREDENTIALS");
    throw new VtopIntegrationError("MISSING_AUTHORIZED_ID");
  }
  if (!safeStudentId.test(authorizedId)) throw new VtopIntegrationError("MISSING_AUTHORIZED_ID");
  const csrf = csrfFrom($);
  if (!csrf) throw new VtopIntegrationError("MISSING_CSRF");

  const semesterCandidate = clean(
    $('select[name="semesterSubId"] option[selected], select[name="semSubId"] option[selected]').first().attr("value")
      ?? $('input[name="semesterSubId"], input[name="semSubId"]').first().attr("value"),
  );
  const semesterId = semesterCandidate && safeSemesterId.test(semesterCandidate) ? semesterCandidate : undefined;
  return { authorizedId: authorizedId.toUpperCase(), csrf, semesterId };
}

export function parseSemesterOptions(html: string) {
  const $ = cheerio.load(html);
  assertNotLoginPage($);
  const semesters = $("option").map((_, option) => {
    const id = clean($(option).attr("value"));
    const name = clean($(option).text());
    return id && name && safeSemesterId.test(id) ? { id, name } : undefined;
  }).get().filter((semester): semester is { id: string; name: string } => Boolean(semester));
  if (!semesters.length) unexpected();
  return semesters;
}

export function parseVerifiedDashboardHtml(html: string, expectedAuthorizedId: string) {
  const parsed = parseAuthenticationHtml(html);
  if (parsed.authorizedId.toUpperCase() !== expectedAuthorizedId.toUpperCase()) {
    throw new VtopIntegrationError("INVALID_SESSION");
  }
  return { csrf: parsed.csrf };
}

export function parseVerifiedProfileHtml(html: string) {
  const $ = cheerio.load(html);
  assertNotLoginPage($);
  const text = $.text();
  if (/not\s+authorized|session\s+expired/i.test(text)) throw new VtopIntegrationError("SESSION_EXPIRED");
  if (!$('table').length || !/student\s*profile|application\s*number|programme|branch|school/i.test(text)) unexpected();
  return { csrf: csrfFrom($) };
}

export function parseAttendanceHtml(html: string): ParsedAttendanceCourse[] {
  const $ = cheerio.load(html);
  assertNotLoginPage($);
  const courses: ParsedAttendanceCourse[] = [];
  $("#getStudentDetails table tbody tr").each((_, row) => {
    const cells = $(row).find("td");
    if (cells.length < 12) return;
    const baseCode = clean(cells.eq(1).text());
    const courseTitle = clean(cells.eq(2).text());
    if (!baseCode || !courseTitle) return;
    const slotName = clean(cells.eq(4).text());
    const onclick = cells.eq(13).find("a").attr("onclick") ?? "";
    const detail = onclick.match(/processViewAttendanceDetail\('([^']+)','([^']+)'\)/);
    const attendedText = cells.eq(9).text().trim();
    const totalText = cells.eq(10).text().trim();
    if (!/^\d+$/.test(attendedText) || !/^\d+$/.test(totalText)) unexpected();
    const attended = Number(attendedText);
    const total = Number(totalText);
    if (!Number.isSafeInteger(attended) || !Number.isSafeInteger(total) || attended > total) unexpected();
    courses.push({
      courseCode: `${baseCode}${slotName?.startsWith("L") ? "(L)" : "(T)"}`,
      courseTitle,
      courseType: clean(cells.eq(3).text()),
      slotName,
      faculty: clean(cells.eq(5).text()),
      attendedClasses: attended,
      totalClasses: total,
      attendancePercentage: clean(cells.eq(11).text()),
      classId: detail?.[1],
      detailClassId: detail?.[1],
    });
  });
  if (!courses.length && !/no\s+(?:record|data)|attendance\s+(?:is\s+)?not\s+available/i.test($.text())) unexpected();
  return courses;
}

export function parseAttendanceDetailHtml(html: string) {
  const $ = cheerio.load(html);
  assertNotLoginPage($);
  const records: { date: string; status: string }[] = [];
  $("table.table tr").each((index, row) => {
    if (index === 0) return;
    const cells = $(row).find("td");
    if (cells.length < 5) return;
    const date = clean(cells.eq(1).text());
    const status = clean(cells.eq(4).text());
    if (date && status) records.push({ date, status });
  });
  return records;
}

export function parseTimetableHtml(html: string): ParsedTimetableCourse[] {
  const $ = cheerio.load(html);
  assertNotLoginPage($);
  const rows: ParsedTimetableCourse[] = [];
  $("table.table tbody tr").each((_, row) => {
    const cells = $(row).find("td");
    if (cells.length < 9) return;
    const titleCell = clean(cells.eq(2).text());
    if (!titleCell) return;
    const baseCode = titleCell.split(" ")[0];
    const slotVenue = clean(cells.eq(7).text());
    if (!baseCode) return;
    rows.push({
      courseCode: `${baseCode}${slotVenue?.startsWith("L") ? "(L)" : "(T)"}`,
      courseTitle: titleCell.replace(new RegExp(`^${baseCode}\\s*[-:]?\\s*`), "") || titleCell,
      credits: clean(cells.eq(3).text())?.split(" ")[4],
      category: clean(cells.eq(4).text()),
      classId: clean(cells.eq(6).text()),
      slotVenue,
      faculty: clean(cells.eq(8).text()),
    });
  });
  if (!rows.length && !/no\s+(?:record|data)|timetable\s+(?:is\s+)?not\s+available/i.test($.text())) unexpected();
  return rows;
}

function cells($: cheerio.CheerioAPI, row: AnyNode) {
  return $(row).find("th, td").map((_, cell) => clean($(cell).text()) ?? "").get();
}

function parseTimetableGridCell(value: string) {
  const parts = value.split("-").map(part => part.trim()).filter(Boolean);
  const courseIndex = parts.findIndex(part => /^[A-Z]{2,8}\d{3,4}[A-Z]?$/i.test(part));
  if (courseIndex < 1 || parts.length < courseIndex + 3) return undefined;
  return {
    slotName: parts[0],
    courseCode: parts[courseIndex].toUpperCase(),
    typeCode: parts[courseIndex + 1].toUpperCase(),
    venue: parts.slice(courseIndex + 2, -1).join("-") || undefined,
  };
}

export function parseWeeklyTimetableHtml(html: string): ParsedWeeklyTimetableEntry[] {
  const $ = cheerio.load(html);
  assertNotLoginPage($);
  const courses = parseTimetableHtml(html);
  const byCode = new Map(courses.map(course => [course.courseCode.toUpperCase(), course]));
  const entries: ParsedWeeklyTimetableEntry[] = [];
  const dayNumbers: Record<string, number> = { MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6, SUN: 0 };

  $("table").each((_, table) => {
    const rows = $(table).find("tr").toArray();
    if (rows.length < 6) return;
    const first = cells($, rows[0]);
    const second = cells($, rows[1]);
    const third = cells($, rows[2]);
    const fourth = cells($, rows[3]);
    if (first[0]?.toUpperCase() !== "THEORY" || first[1]?.toLowerCase() !== "start" || third[0]?.toUpperCase() !== "LAB" || third[1]?.toLowerCase() !== "start") return;
    const timeSets = {
      Theory: { starts: first.slice(2), ends: second.slice(1) },
      Lab: { starts: third.slice(2), ends: fourth.slice(1) },
    } as const;

    for (let rowIndex = 4; rowIndex < rows.length; rowIndex += 2) {
      const theoryRow = cells($, rows[rowIndex]);
      const dayOfWeek = dayNumbers[theoryRow[0]?.toUpperCase()];
      if (dayOfWeek === undefined) continue;
      const labRow = rows[rowIndex + 1] ? cells($, rows[rowIndex + 1]) : [];
      for (const [courseType, rowCells, offset] of [["Theory", theoryRow, 2], ["Lab", labRow, 1]] as const) {
        const times = timeSets[courseType];
        let previous: ParsedWeeklyTimetableEntry | undefined;
        rowCells.slice(offset).forEach((value, column) => {
          if (/^lunch$/i.test(value)) { previous = undefined; return; }
          const parsed = parseTimetableGridCell(value);
          const startTime = times.starts[column];
          const endTime = times.ends[column];
          if (!parsed || !/^\d{2}:\d{2}$/.test(startTime ?? "") || !/^\d{2}:\d{2}$/.test(endTime ?? "")) { previous = undefined; return; }
          const decoratedCode = `${parsed.courseCode}${courseType === "Lab" ? "(L)" : "(T)"}`;
          const course = byCode.get(decoratedCode);
          if (previous && previous.courseCode === decoratedCode && previous.venue === parsed.venue && previous.endTime === startTime) {
            previous.endTime = endTime;
            previous.slotName = `${previous.slotName}+${parsed.slotName}`;
            return;
          }
          previous = {
            dayOfWeek,
            startTime,
            endTime,
            slotName: parsed.slotName,
            courseId: course?.classId,
            courseCode: decoratedCode,
            courseTitle: course?.courseTitle ?? parsed.courseCode,
            venue: parsed.venue,
            faculty: course?.faculty,
            courseType,
          };
          entries.push(previous);
        });
      }
    }
  });
  if (!entries.length && !/no\s+(?:record|data)|timetable\s+(?:is\s+)?not\s+available/i.test($.text())) unexpected();
  return entries;
}

export function parseGradesHtml(html: string) {
  const $ = cheerio.load(html);
  assertNotLoginPage($);
  const grades: ParsedGradeCourse[] = [];
  let sgpa: string | undefined;
  $("table.table-bordered tr").each((_, row) => {
    const text = clean($(row).text()) ?? "";
    const gpaMatch = text.match(/\bGPA\s*:\s*([\d.]+)/i);
    if (gpaMatch) sgpa = gpaMatch[1];
    const cells = $(row).find("td");
    if (cells.length < 11) return;
    const courseCode = clean(cells.eq(1).text());
    const courseTitle = clean(cells.eq(2).text());
    if (!courseCode || !courseTitle) return;
    const onclick = cells.eq(11).find("button").attr("onclick") ?? "";
    grades.push({
      courseId: onclick.match(/getGradeViewDetails\('([^']+)'\)/)?.[1],
      courseCode,
      courseTitle,
      courseType: clean(cells.eq(3).text()),
      grade: clean(cells.eq(10).text()),
    });
  });
  if (!grades.length && !/no\s+(?:record|data)|grade\s+(?:is\s+)?not\s+available/i.test($.text())) unexpected();
  return { sgpa, grades };
}

const gradeLetters = new Set(["S", "A", "B", "C", "D", "E", "F", "N"]);

function tableRows($: cheerio.CheerioAPI, table: AnyNode) {
  const rows: string[][] = [];
  $(table).find("tr").each((_, row) => {
    const cells: string[] = [];
    $(row).find("th, td").each((__, cell) => { cells.push(clean($(cell).text()) ?? ""); });
    if (cells.some(Boolean)) rows.push(cells);
  });
  return rows;
}

/** Parse VTOP's provider-authoritative cumulative grade-history response. */
export function parseGradeHistoryHtml(html: string): ParsedGradeHistory {
  const $ = cheerio.load(html);
  assertNotLoginPage($);
  const summary: ParsedGradeHistory["summary"] = {};

  $("table").each((_, table) => {
    const rows = tableRows($, table);
    if (rows.length < 2) return;
    const headers = rows[0].map(value => value.toLowerCase());
    const values = rows[1];
    const cgpaIndex = headers.findIndex(value => /\bcgpa\b/.test(value));
    const earnedIndex = headers.findIndex(value => /credits?\s+earned/.test(value));
    if (cgpaIndex >= 0 && values[cgpaIndex]) summary.cgpa = values[cgpaIndex];
    if (earnedIndex >= 0 && values[earnedIndex]) summary.creditsEarned = values[earnedIndex];

    if (/curriculum\s+details/i.test(rows.flat().join(" "))) {
      for (const row of rows) {
        if (!/^total\s+credits?$/i.test(row[0] ?? "")) continue;
        const numbers = row.slice(1).filter(value => /^\d+(?:\.\d+)?$/.test(value));
        if (numbers[0]) summary.creditsRequired = numbers[0];
        if (!summary.creditsEarned && numbers[1]) summary.creditsEarned = numbers[1];
      }
    }
  });

  const grouped = new Map<string, ParsedHistoricalGradeCourse[]>();
  $("tr.tableContent, tr.fixedContent").each((_, row) => {
    if ((($(row).attr("id") ?? "").startsWith("detailsView_"))) return;
    const cells = $(row).find("td").map((__, cell) => clean($(cell).text()) ?? "").get();
    if (cells.length < 5) return;
    const codeIndex = cells.findIndex(value => /^[A-Z]{2,8}\d{3,4}[A-Z]?(?:\([LTPE]\))?$/i.test(value));
    const monthIndex = cells.findIndex(value => /^(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[\s.,'-]+20\d{2}$/i.test(value));
    if (codeIndex < 0 || monthIndex < 0) return;
    const gradeIndex = cells.findIndex((value, index) => index > codeIndex && gradeLetters.has(value.toUpperCase()));
    if (gradeIndex < 0) return;

    const courseCode = cells[codeIndex];
    const descriptive = cells.slice(codeIndex + 1, gradeIndex).filter(value =>
      value && !/^\d+(?:\.\d+)?$/.test(value) && !/^(?:embedded|theory|lab|laboratory|project|practical)$/i.test(value),
    );
    const courseTitle = descriptive[0];
    if (!courseTitle) return;
    const numericBeforeGrade = cells.slice(codeIndex + 1, gradeIndex).filter(value => /^\d+(?:\.\d+)?$/.test(value));
    const credits = numericBeforeGrade.find(value => Number(value) > 0 && Number(value) <= 30);
    const examMonth = cells[monthIndex];
    const grade: ParsedHistoricalGradeCourse = {
      courseCode,
      courseTitle,
      courseType: cells.slice(codeIndex + 1, gradeIndex).find(value => /^(?:embedded|theory|lab|laboratory|project|practical)$/i.test(value)),
      credits,
      grade: cells[gradeIndex].toUpperCase(),
      examMonth,
    };
    grouped.set(examMonth, [...(grouped.get(examMonth) ?? []), grade]);
  });

  if (!Object.values(summary).some(Boolean) && !grouped.size) unexpected();
  return { summary, semesters: [...grouped].map(([examMonth, grades]) => ({ examMonth, grades })) };
}

export function parseCalendarHtml(html: string): { month: string; events: ParsedCalendarEvent[] } {
  const $ = cheerio.load(html);
  assertNotLoginPage($);
  const month = clean($("h4").first().text());
  if (!month) unexpected();
  const monthDate = new Date(`${month} 1 00:00:00 GMT+0530`);
  if (Number.isNaN(monthDate.getTime())) unexpected();
  const events: ParsedCalendarEvent[] = [];
  $("table.calendar-table tbody tr td").each((_, cell) => {
    const spans = $(cell).find("span");
    const day = Number.parseInt(spans.first().text().trim(), 10);
    if (!Number.isInteger(day) || day < 1 || day > 31) return;
    spans.slice(1).each((__, span) => {
      const title = clean($(span).text());
      if (!title) return;
      const lower = title.toLowerCase();
      const category = title.match(/\(([^)]+)\)/)?.[1]?.trim();
      events.push({
        title,
        date: `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
        category,
        eventType: lower.includes("holiday") ? "HOLIDAY" : /cat\s*-?\s*(?:2|ii)\b/i.test(title) ? "CAT_2" : /cat\s*-?\s*(?:1|i)\b/i.test(title) ? "CAT_1" : lower.includes("fat") ? "FAT" : "OTHER",
      });
    });
  });
  return { month, events };
}
