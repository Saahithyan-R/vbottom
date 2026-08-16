import type { DashboardData, GradeItem } from "@/lib/types";

export const mockDashboardData: DashboardData = {
  student: { name: "Aarav", registrationNumber: "22BCE1042", semester: "Fall Semester 2026–27" },
  cgpa: 8.74,
  credits: { earned: 86, required: 160 },
  attendance: { overall: 87, attended: 242, total: 278 },
  todaysClasses: [
    { id: "c1", code: "CSE3012", name: "Artificial Intelligence", faculty: "Dr. Meera Nair", room: "SJT 418", color: "#386a54", credits: 4, startTime: "09:00", endTime: "09:50", type: "Theory" },
    { id: "c2", code: "CSE3001", name: "Software Engineering", faculty: "Prof. Arun Kumar", room: "SJT 202", color: "#b46b35", credits: 3, startTime: "11:00", endTime: "11:50", type: "Theory" },
    { id: "c3", code: "CSE3012L", name: "AI Laboratory", faculty: "Dr. Meera Nair", room: "PRP 214", color: "#5d56a5", credits: 2, startTime: "14:00", endTime: "15:40", type: "Lab" },
  ],
  subjects: [
    { courseId: "c1", code: "CSE3012", name: "Artificial Intelligence", attended: 35, total: 38, percentage: 92, status: "safe" },
    { courseId: "c2", code: "CSE3001", name: "Software Engineering", attended: 31, total: 37, percentage: 84, status: "safe" },
    { courseId: "c4", code: "MAT3004", name: "Applied Linear Algebra", attended: 28, total: 36, percentage: 78, status: "warning" },
    { courseId: "c5", code: "STS3002", name: "Competitive Coding", attended: 22, total: 31, percentage: 71, status: "critical" },
  ],
  assignments: [
    { id: "a1", title: "Search algorithms report", courseCode: "CSE3012", courseName: "Artificial Intelligence", dueDate: "2026-08-17", dueLabel: "Due Monday", status: "upcoming", priority: "high" },
    { id: "a2", title: "UML case study", courseCode: "CSE3001", courseName: "Software Engineering", dueDate: "2026-08-20", dueLabel: "Due in 5 days", status: "upcoming", priority: "medium" },
    { id: "a3", title: "Problem set 4", courseCode: "MAT3004", courseName: "Applied Linear Algebra", dueDate: "2026-08-23", dueLabel: "Due in 8 days", status: "upcoming", priority: "low" },
  ],
  tasks: [
    { id: "t1", title: "Revise minimax and alpha-beta pruning", category: "Study", time: "17:00", completed: false },
    { id: "t2", title: "Submit club registration form", category: "Personal", time: "19:30", completed: false },
    { id: "t3", title: "Email project update to mentor", category: "Project", completed: true },
  ],
  goals: [
    { id: "g1", title: "2 focused study sessions", progress: 50, target: "1 of 2 complete" },
    { id: "g2", title: "Solve 5 coding problems", progress: 60, target: "3 of 5 solved" },
  ],
  events: [
    { id: "e1", title: "TechnoVIT orientation", date: "2026-08-18", day: "18", month: "AUG", time: "4:00 PM", location: "Anna Auditorium", type: "university" },
    { id: "e2", title: "Project sync", date: "2026-08-19", day: "19", month: "AUG", time: "7:30 PM", location: "Google Meet", type: "meeting" },
    { id: "e3", title: "Library book return", date: "2026-08-22", day: "22", month: "AUG", time: "5:00 PM", location: "Central Library", type: "personal" },
  ],
};

export const mockGrades: GradeItem[] = [
  { courseCode: "CSE2001", courseName: "Data Structures and Algorithms", credits: 4, grade: "A", points: 9 },
  { courseCode: "CSE2004", courseName: "Database Management Systems", credits: 4, grade: "S", points: 10 },
  { courseCode: "MAT2002", courseName: "Discrete Mathematics", credits: 4, grade: "A", points: 9 },
  { courseCode: "ECE2003", courseName: "Computer Architecture", credits: 3, grade: "B", points: 8 },
];
