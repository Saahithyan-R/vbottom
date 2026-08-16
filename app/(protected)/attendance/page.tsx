import Link from "next/link";
import { AlertTriangle, BookOpen, Calculator, CheckCircle2, Clock3, Database, MapPin, UserRound, XCircle } from "lucide-react";
import { PageHeading } from "@/components/layout/page-heading";
import { AttendanceSyncButton } from "@/components/attendance/sync-button";
import { Progress } from "@/components/ui/progress";
import { requireUser } from "@/lib/auth/session";
import { DEFAULT_MINIMUM_ATTENDANCE_PERCENT } from "@/lib/attendance-planner/calculations";
import { getVtopConnectionStateForUser, isVtopAttendanceProviderConfigured } from "@/lib/vtop/service";
import { getStoredAttendance } from "@/services/attendance-service";
import { updatedLabel } from "@/lib/date-format";

function statusStyle(status: string) {
  if (status === "PRESENT") return { label: "Present", className: "bg-emerald-50 text-emerald-700", icon: CheckCircle2 };
  if (status === "ABSENT") return { label: "Absent", className: "bg-red-50 text-red-600", icon: XCircle };
  if (status === "ON_DUTY") return { label: "On duty", className: "bg-blue-50 text-blue-700", icon: CheckCircle2 };
  return { label: "Cancelled", className: "bg-black/[0.04] text-black/50", icon: XCircle };
}

export default async function AttendancePage() {
  const user = await requireUser();
  let attendance;
  let connectionState;
  try {
    [attendance, connectionState] = await Promise.all([
      getStoredAttendance(user.id),
      getVtopConnectionStateForUser(user.id),
    ]);
  } catch {
    return <><PageHeading title="Attendance" description="Your attendance at a glance." /><div className="panel p-8 text-center"><Database className="mx-auto text-red-500" /><h2 className="mt-4 font-bold">Attendance couldn’t be loaded</h2><p className="mt-2 text-sm text-black/45">Something went wrong while loading this page. Please try again.</p></div></>;
  }
  const providerConfigured = isVtopAttendanceProviderConfigured();
  const totalAttended = attendance.courses.reduce((sum, course) => sum + course.attended, 0);
  const totalConducted = attendance.courses.reduce((sum, course) => sum + course.total, 0);
  const overall = totalConducted ? Number(((totalAttended / totalConducted) * 100).toFixed(1)) : 0;

  if (connectionState.status !== "connected" && attendance.courses.length === 0) {
    const expired = connectionState.status === "expired";
    return <><PageHeading title="Attendance" description="Your attendance at a glance." /><div className="panel mx-auto max-w-2xl p-8 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-amber-50 text-amber-700"><AlertTriangle /></span><h2 className="mt-4 text-lg font-bold">{expired ? "Your VTOP connection has expired" : "Connect VTOP to view attendance"}</h2><p className="mt-2 text-sm text-black/45">{expired ? "Reconnect VTOP to refresh your academic data." : "Connect VTOP in Settings, then sync your attendance."}</p><Link href="/settings#academic-integration" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white">Open Settings</Link></div></>;
  }

  return <><PageHeading title="Attendance" description="Your latest attendance and course-wise breakdown." action={<div className="flex flex-wrap gap-2"><Link href="/attendance/planner" className="flex min-h-11 items-center gap-2 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-semibold"><Calculator size={15} />Attendance Planner</Link>{connectionState.status === "connected" && <AttendanceSyncButton disabled={!providerConfigured} />}</div>} />
    {connectionState.status !== "connected" && <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"><AlertTriangle size={18} className="mt-0.5 shrink-0" /><div><p className="font-semibold">Showing your saved attendance</p><p className="mt-1 text-amber-800/70">Reconnect VTOP whenever you want to refresh it.</p></div></div>}
    {!providerConfigured && <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"><AlertTriangle size={18} className="mt-0.5 shrink-0" /><div><p className="font-semibold">Attendance sync isn’t available</p><p className="mt-1 text-amber-800/70">Please try again after the VTOP connection has been configured.</p></div></div>}
    {attendance.courses.length === 0 ? <div className="panel p-10 text-center"><BookOpen className="mx-auto text-black/25" /><h2 className="mt-4 font-bold">No attendance data yet</h2><p className="mt-2 text-sm text-black/45">Connect VTOP and choose Sync Attendance.</p></div> : <div className="space-y-6"><section className="grid gap-4 sm:grid-cols-3"><div className="panel p-5"><p className="eyebrow">Overall attendance</p><p className="mt-3 text-3xl font-bold tracking-[-0.05em]">{overall}%</p><Progress value={overall} className="mt-4" /></div><div className="panel p-5"><p className="eyebrow">Classes attended</p><p className="mt-3 text-3xl font-bold tracking-[-0.05em]">{totalAttended}<span className="text-base font-medium text-black/35"> / {totalConducted}</span></p><p className="mt-3 text-xs text-black/45">Across {attendance.courses.length} courses</p></div><div className="panel p-5"><p className="eyebrow">Attendance data</p><p className="mt-3 text-base font-bold">{updatedLabel(attendance.lastSyncedAt)}</p></div></section>
      <section className="grid gap-4 xl:grid-cols-2">{attendance.courses.map(course => { const safe = course.attended * 100 >= course.total * DEFAULT_MINIMUM_ATTENDANCE_PERCENT; const bar = safe ? "bg-emerald-600" : course.percentage >= 65 ? "bg-amber-500" : "bg-red-500"; return <article key={course.id} className="panel p-5"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold text-black/40">{course.code}{course.courseType ? ` · ${course.courseType}` : ""}</p><h2 className="mt-1 font-bold">{course.title}</h2></div><span className={safe ? "text-2xl font-bold text-emerald-700" : course.percentage >= 65 ? "text-2xl font-bold text-amber-700" : "text-2xl font-bold text-red-600"}>{course.percentage}%</span></div><Progress value={course.percentage} className="mt-4" indicatorClassName={bar} /><p className="mt-2 text-xs text-black/45">{course.attended} attended of {course.total} conducted</p><div className="mt-4 grid gap-2 border-t border-black/[0.06] pt-4 text-xs text-black/50 sm:grid-cols-2">{course.faculty && <span className="flex items-center gap-1.5"><UserRound size={13} />{course.faculty}</span>}{course.venue && <span className="flex items-center gap-1.5"><MapPin size={13} />{course.venue}</span>}<span className="flex items-center gap-1.5"><BookOpen size={13} />{course.credits} credits</span>{course.slot && <span className="flex items-center gap-1.5"><Clock3 size={13} />{course.slot}</span>}</div><details className="mt-4 border-t border-black/[0.06] pt-4"><summary className="cursor-pointer text-sm font-semibold text-forest">Attendance history ({course.records.length})</summary>{course.records.length === 0 ? <p className="mt-3 text-sm text-black/40">No individual class records were provided.</p> : <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">{course.records.map(record => { const style = statusStyle(record.status); const Icon = style.icon; return <div key={record.id} className="flex items-center justify-between rounded-xl bg-[#fafaf7] px-3 py-2"><span className="text-sm">{record.date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span><span className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${style.className}`}><Icon size={12} />{style.label}</span></div>; })}</div>}</details></article>; })}</section>
    </div>}
  </>;
}
