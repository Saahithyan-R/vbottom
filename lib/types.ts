export type Tone = "green" | "amber" | "red" | "blue" | "violet";

export interface Course {
  id: string;
  code: string;
  name: string;
  faculty: string;
  room: string;
  color: string;
  credits: number;
}

export interface ClassSession extends Course {
  startTime: string;
  endTime: string;
  type: "Theory" | "Lab";
}

export interface AttendanceItem {
  courseId: string;
  code: string;
  name: string;
  attended: number;
  total: number;
  percentage: number;
  status: "safe" | "warning" | "critical";
}

export interface AssignmentItem {
  id: string;
  title: string;
  courseCode: string;
  courseName: string;
  dueDate: string;
  dueLabel: string;
  status: "upcoming" | "submitted" | "overdue";
  priority: "low" | "medium" | "high";
}

export interface TaskItem {
  id: string;
  title: string;
  category: string;
  time?: string;
  completed: boolean;
}

export interface GoalItem {
  id: string;
  title: string;
  progress: number;
  target: string;
}

export interface EventItem {
  id: string;
  title: string;
  date: string;
  day: string;
  month: string;
  time: string;
  location: string;
  type: "personal" | "university" | "meeting";
}

export interface GradeItem {
  courseCode: string;
  courseName: string;
  credits: number;
  grade: string;
  points: number;
}

export interface DashboardData {
  student: { name: string; registrationNumber: string; semester: string };
  cgpa: number;
  credits: { earned: number; required: number };
  attendance: { overall: number; attended: number; total: number };
  todaysClasses: ClassSession[];
  subjects: AttendanceItem[];
  assignments: AssignmentItem[];
  tasks: TaskItem[];
  goals: GoalItem[];
  events: EventItem[];
}
