import { BarChart3, BookOpen, CalendarCheck2, GraduationCap } from "lucide-react";
import { getDashboardData } from "@/services/academic-service";
import { StatCard } from "@/components/cards/stat-card";
import { CourseCard } from "@/components/cards/course-card";
import { AttendanceCard } from "@/components/cards/attendance-card";
import { AssignmentCard } from "@/components/cards/assignment-card";
import { TaskCard } from "@/components/cards/task-card";
import { GoalCard } from "@/components/cards/goal-card";
import { EventCard } from "@/components/cards/event-card";
import { SectionHeader } from "@/components/ui/section";
import { Progress } from "@/components/ui/progress";
import { requireUser } from "@/lib/auth/session";
import { getEvents, getGoals, getTasks } from "@/services/productivity-service";
import { getAssignments } from "@/services/academic-service";
import { getAcademicSummary } from "@/services/grades-service";
import { DEFAULT_MINIMUM_ATTENDANCE_PERCENT } from "@/lib/attendance-planner/calculations";

export default async function DashboardPage() {
  const user = await requireUser();
  const [base, tasks, goals, events, assignments, academicSummary] = await Promise.all([getDashboardData(user.id), getTasks(user.id), getGoals(user.id), getEvents(user.id), getAssignments(user.id), getAcademicSummary(user.id).catch(() => null)]);
  const data = { ...base, cgpa: academicSummary?.cgpa ?? base.cgpa, credits: { earned: academicSummary?.creditsEarned ?? base.credits.earned, required: academicSummary?.creditsRequired ?? base.credits.required }, student: { ...base.student, name: user.name?.split(" ")[0] ?? "Student", registrationNumber: user.registrationNumber ?? "Not set" }, tasks, goals, events, assignments };
  const hasCgpa = academicSummary?.cgpa !== undefined;
  const hasCredits = academicSummary?.creditsEarned !== undefined && academicSummary.creditsRequired !== undefined;
  const creditProgress = data.credits.required > 0 ? Math.round((data.credits.earned / data.credits.required) * 100) : 0;
  const now = new Date();
  const dateLabel = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(now);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(now));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const remainingTasks = data.tasks.filter(task => !task.completed).length;
  return <div className="space-y-7">
    <section className="flex min-h-[190px] flex-col justify-end gap-5 rounded-[2.25rem] bg-forest-soft/90 p-6 sm:flex-row sm:items-end sm:justify-between sm:p-8 lg:min-h-[220px]"><div><p className="eyebrow text-forest/60">{dateLabel}</p><h1 className="mt-2 text-4xl font-bold leading-[1.05] tracking-[-0.055em] sm:text-5xl">{greeting},<br className="hidden sm:block" /> {data.student.name}.</h1><p className="mt-3 text-sm text-forest/65">Here’s what’s happening with your academics today.</p></div><p className="w-fit rounded-full bg-white/70 px-4 py-2 text-xs font-semibold text-forest shadow-sm">{data.student.semester}</p></section>

    <section className="grid gap-4 md:grid-cols-3">
      <StatCard label="Current CGPA" value={hasCgpa ? data.cgpa.toFixed(2) : "—"} detail={hasCgpa ? "From your academic record" : "Update Grades to load your CGPA"} icon={GraduationCap} accent />
      <article className="panel p-6"><div className="flex items-start justify-between"><div><p className="eyebrow">Credits completed</p><p className="mt-3 text-3xl font-bold tracking-[-0.05em]">{hasCredits ? data.credits.earned : "—"}<span className="text-base font-medium text-black/35"> / {hasCredits ? data.credits.required : "—"}</span></p></div><span className="rounded-2xl bg-forest-soft p-3 text-forest"><BookOpen size={19} /></span></div><Progress value={creditProgress} className="mt-5" /><p className="mt-2 text-xs text-black/45">{hasCredits ? `${creditProgress}% of degree requirement` : "Update Grades to load credit progress"}</p></article>
      <StatCard label="Overall attendance" value={data.attendance.total ? `${data.attendance.overall}%` : "—"} detail={data.attendance.total ? `${data.attendance.attended} of ${data.attendance.total} classes` : "Sync Attendance to load your records"} icon={BarChart3} />
    </section>

    <section className="grid gap-6 xl:grid-cols-[1.35fr_.65fr]">
      <div className="panel p-5"><SectionHeader title="Today’s classes" subtitle={`${data.todaysClasses.length} sessions scheduled`} href="/schedule" />{data.todaysClasses.length ? <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">{data.todaysClasses.map(course => <CourseCard key={course.id} course={course} />)}</div> : <div className="flex min-h-28 items-center gap-4 rounded-2xl border border-dashed border-black/10 bg-black/[0.015] px-5 py-4"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-forest-soft text-forest"><CalendarCheck2 size={19} /></span><div><p className="text-sm font-semibold">No classes today</p><p className="mt-1 text-xs text-black/40">Open Schedule to view or refresh your timetable.</p></div></div>}</div>
      <div className="panel p-5"><SectionHeader title="Today’s goals" subtitle="Keep the momentum going" /><div className="space-y-3">{data.goals.map(goal => <GoalCard key={goal.id} goal={goal} />)}</div></div>
    </section>

    <section className="panel p-5"><SectionHeader title="Attendance by subject" subtitle={`Minimum recommended attendance is ${DEFAULT_MINIMUM_ATTENDANCE_PERCENT}%`} href="/attendance" /><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{data.subjects.map(item => <AttendanceCard key={item.courseId} item={item} />)}</div></section>

    <section className="grid gap-6 xl:grid-cols-3">
      <div className="panel p-5"><SectionHeader title="Upcoming assignments" subtitle="Plan your submissions" href="/assignments" /><div className="space-y-2.5">{data.assignments.map(item => <AssignmentCard key={item.id} assignment={item} />)}</div></div>
      <div className="panel p-5"><SectionHeader title="Today’s tasks" subtitle={`${remainingTasks} ${remainingTasks === 1 ? "task" : "tasks"} remaining`} href="/tasks" /><div className="divide-y divide-black/[0.06]">{data.tasks.map(item => <TaskCard key={item.id} task={item} />)}</div></div>
      <div className="panel p-5"><SectionHeader title="Upcoming events" subtitle="Your next few dates" href="/calendar" /><div className="divide-y divide-black/[0.06]">{data.events.map(item => <EventCard key={item.id} event={item} />)}</div></div>
    </section>
  </div>;
}
