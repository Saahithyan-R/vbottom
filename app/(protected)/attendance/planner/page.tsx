import Link from "next/link";
import { AlertTriangle, ArrowLeft, Database, RefreshCw } from "lucide-react";
import { AttendancePlanner, type AttendancePlannerCourseDisplay } from "@/components/attendance/attendance-planner";
import { PageHeading } from "@/components/layout/page-heading";
import { DEFAULT_ATTENDANCE_PLANNER_CONFIG } from "@/lib/attendance-planner/calculations";
import { APP_TIME_ZONE, indiaTime } from "@/lib/calendar/date-time";
import { requireUser } from "@/lib/auth/session";
import { getVtopConnectionStateForUser } from "@/lib/vtop/service";
import { getAttendancePlannerData } from "@/services/attendance-planner-service";
import { updatedLabel } from "@/lib/date-format";

function freshness(value: Date | null) {
  return updatedLabel(value);
}

export default async function AttendancePlannerPage() {
  const user = await requireUser();
  const [data, connection] = await Promise.all([getAttendancePlannerData(user.id), getVtopConnectionStateForUser(user.id)]);
  const courses: AttendancePlannerCourseDisplay[] = data.courses.map(course => ({
    id: course.id,
    code: course.code,
    title: course.title,
    courseType: course.courseType,
    slot: course.slot,
    venue: course.venue,
    attended: course.attended,
    total: course.total,
    currentPercentage: course.currentPercentage,
    status: course.status,
    upcomingClasses: course.upcomingClasses.map(entry => ({ id: entry.id, startsAt: entry.startsAt.toISOString(), endsAt: entry.endsAt.toISOString(), displayDate: entry.startsAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: APP_TIME_ZONE }), displayTime: `${indiaTime(entry.startsAt)}–${indiaTime(entry.endsAt)}`, venue: entry.venue, slot: entry.slot })),
    milestones: course.milestones.map(milestone => milestone.available ? { kind: milestone.kind, available: true, title: milestone.title, displayDate: milestone.startsAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: milestone.allDay ? "UTC" : APP_TIME_ZONE }), passed: milestone.passed, classesRemaining: milestone.classesRemaining, maximumSkips: milestone.maximumSkips, projectedMinimum: milestone.projectedMinimum, attendAllPercentage: milestone.attendAllPercentage, skipAllPercentage: milestone.skipAllPercentage } : { kind: milestone.kind, available: false }),
  }));
  if (data.courses.length === 0) {
    const disconnected = connection.status !== "connected";
    return <><PageHeading title="Attendance Planner" description="See how upcoming classes may affect your attendance." /><div className="panel mx-auto max-w-2xl p-9 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-amber-50 text-amber-700">{disconnected ? <AlertTriangle /> : <RefreshCw />}</span><h2 className="mt-4 text-lg font-bold">{disconnected ? "Connect VTOP to plan your attendance" : "Update attendance first"}</h2><p className="mt-2 text-sm text-black/45">Attendance totals are needed before a plan can be calculated.</p><Link href={disconnected ? "/settings#academic-integration" : "/attendance"} className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white">{disconnected ? "Open Settings" : "Open Attendance"}</Link></div></>;
  }
  return <><PageHeading eyebrow="Planning tools" title="Attendance Planner" description="See how upcoming classes may affect your attendance." action={<Link href="/attendance" className="flex min-h-11 items-center gap-2 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-semibold"><ArrowLeft size={15} />Attendance</Link>} />{connection.status !== "connected" && <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"><AlertTriangle size={18} className="mt-0.5" /><div><p className="font-semibold">VTOP is disconnected</p><p className="mt-1 text-amber-800/70">Planning remains available from your saved data. Reconnect when you want to update it.</p></div></div>}{!data.hasMilestones && <div className="mb-5 rounded-2xl border border-black/[0.07] bg-white p-4 text-sm text-black/55">Choose a “Plan until” date for each course.</div>}<section className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><div className="panel p-5"><p className="eyebrow">Minimum required</p><p className="mt-3 text-3xl font-bold tracking-[-0.05em]">{data.config.minimumAttendancePercent}%</p><p className="mt-2 text-xs text-black/40">Attendance target</p></div><div className="panel p-5"><p className="eyebrow">Currently safe</p><p className="mt-3 text-3xl font-bold tracking-[-0.05em]">{data.safeCourses}<span className="text-base font-medium text-black/35"> / {data.courses.length}</span></p><p className="mt-2 text-xs text-black/40">Courses meeting your target</p></div><div className="panel p-5 sm:col-span-2"><div className="flex items-center gap-2"><Database size={15} className="text-forest" /><p className="eyebrow">Last updated</p></div><div className="mt-3 grid gap-2 text-xs text-black/50 sm:grid-cols-3"><p><strong className="block text-black/70">Attendance</strong>{freshness(data.freshness.attendance)}</p><p><strong className="block text-black/70">Schedule</strong>{freshness(data.freshness.schedule)}</p><p><strong className="block text-black/70">Academic calendar</strong>{freshness(data.freshness.academicCalendar)}</p></div></div></section><AttendancePlanner courses={courses} threshold={DEFAULT_ATTENDANCE_PLANNER_CONFIG.minimumAttendancePercent} /></>;
}
