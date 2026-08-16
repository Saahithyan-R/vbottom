export interface VtopCookieJar {
  header(): string;
  merge(headers: Headers): void;
}

export interface ParsedLoginPage {
  csrf: string;
  captchaImage?: string;
}

export interface ParsedAttendanceCourse {
  courseCode: string;
  courseTitle: string;
  courseType?: string;
  slotName?: string;
  faculty?: string;
  attendedClasses: number;
  totalClasses: number;
  attendancePercentage?: string;
  classId?: string;
  detailClassId?: string;
}

export interface ParsedTimetableCourse {
  courseCode: string;
  courseTitle: string;
  classId?: string;
  credits?: string;
  category?: string;
  slotVenue?: string;
  faculty?: string;
}

export interface ParsedWeeklyTimetableEntry {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotName: string;
  courseId?: string;
  courseCode: string;
  courseTitle: string;
  venue?: string;
  faculty?: string;
  courseType: "Theory" | "Lab";
}

export interface ParsedGradeCourse {
  courseId?: string;
  courseCode: string;
  courseTitle: string;
  courseType?: string;
  grade?: string;
}

export interface ParsedHistoricalGradeCourse extends ParsedGradeCourse {
  credits?: string;
  examMonth: string;
}

export interface ParsedGradeHistory {
  summary: {
    creditsRequired?: string;
    creditsEarned?: string;
    cgpa?: string;
  };
  semesters: {
    examMonth: string;
    grades: ParsedHistoricalGradeCourse[];
  }[];
}

export interface ParsedCalendarEvent {
  title: string;
  date: string;
  category?: string;
  eventType: string;
}
