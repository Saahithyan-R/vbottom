"use client";

import { useMemo, useState } from "react";
import { CalendarClock, ChevronDown, Clock3, MapPin } from "lucide-react";
import { attendanceStatus, calculateAttendanceScenario, calculateMaximumSkips, canSkipUpcomingClass } from "@/lib/attendance-planner/calculations";

interface UpcomingClass {
  id: string;
  startsAt: string;
  endsAt: string;
  displayDate: string;
  displayTime: string;
  venue?: string;
  slot?: string;
}

interface MilestonePlan {
  kind: "CAT_1" | "CAT_2" | "FAT";
  available: boolean;
  title?: string;
  displayDate?: string;
  passed?: boolean;
  classesRemaining?: number;
  maximumSkips?: number;
  projectedMinimum?: number;
  attendAllPercentage?: number;
  skipAllPercentage?: number;
}

export interface AttendancePlannerCourseDisplay {
  id: string;
  code: string;
  title: string;
  courseType?: string;
  slot?: string;
  venue?: string;
  attended: number;
  total: number;
  currentPercentage: number;
  status: "SAFE" | "AT_LIMIT" | "BELOW_THRESHOLD" | "NO_CLASSES";
  upcomingClasses: UpcomingClass[];
  milestones: MilestonePlan[];
}

function percent(value: number) { return `${Number(value.toFixed(1))}%`; }
function statusLabel(status: AttendancePlannerCourseDisplay["status"]) {
  if (status === "SAFE") return "SAFE";
  if (status === "AT_LIMIT") return "AT LIMIT";
  if (status === "BELOW_THRESHOLD") return "BELOW THRESHOLD";
  return "NO CONDUCTED CLASSES";
}
function statusClass(status: AttendancePlannerCourseDisplay["status"]) {
  if (status === "SAFE") return "bg-emerald-50 text-emerald-700";
  if (status === "AT_LIMIT") return "bg-amber-50 text-amber-700";
  if (status === "BELOW_THRESHOLD") return "bg-red-50 text-red-700";
  return "bg-black/[0.04] text-black/50";
}

function CoursePlannerCard({ course, threshold }: { course: AttendancePlannerCourseDisplay; threshold: number }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [untilDate, setUntilDate] = useState("");
  const bulkScenario = calculateAttendanceScenario({ attendedClasses: course.attended, totalClasses: course.total, futureClasses: selected.size, skippedClasses: selected.size });
  const bulkStatus = attendanceStatus(bulkScenario.newAttended, bulkScenario.newTotal, threshold);
  const customClasses = useMemo(() => {
    if (!untilDate) return [];
    const boundary = new Date(`${untilDate}T00:00:00+05:30`);
    if (Number.isNaN(boundary.getTime())) return [];
    return course.upcomingClasses.filter(item => new Date(item.startsAt) < boundary);
  }, [course.upcomingClasses, untilDate]);
  const customMaximum = calculateMaximumSkips({ attendedClasses: course.attended, totalClasses: course.total, minimumAttendancePercent: threshold, classesAvailable: customClasses.length });
  const toggle = (id: string) => setSelected(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  return <article className="panel overflow-hidden"><div className="border-b border-black/[0.06] p-5"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start"><div><p className="text-xs font-semibold text-black/40">{course.code}{course.courseType ? ` · ${course.courseType}` : ""}</p><h2 className="mt-1 text-lg font-bold">{course.title}</h2><p className="mt-2 text-xs text-black/45">{course.attended} attended of {course.total} conducted{course.slot ? ` · ${course.slot}` : ""}</p></div><div className="text-left sm:text-right"><p className="text-3xl font-bold tracking-[-0.05em]">{percent(course.currentPercentage)}</p><span className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${statusClass(course.status)}`}>{statusLabel(course.status)}</span></div></div></div><div className="grid gap-3 p-5 lg:grid-cols-3">{course.milestones.map(milestone => <section key={milestone.kind} className="rounded-2xl border border-black/[0.07] bg-[#fafaf7] p-4"><div className="flex items-center justify-between"><p className="text-xs font-bold">{milestone.kind.replace("_", " ")}</p>{milestone.displayDate && <span className="text-[10px] text-black/40">{milestone.displayDate}</span>}</div>{!milestone.available ? <p className="mt-5 text-sm text-black/40">Not available</p> : milestone.passed ? <p className="mt-5 text-sm text-black/40">This milestone has passed.</p> : <div className="mt-4 space-y-2"><p className="text-sm"><strong>{milestone.classesRemaining}</strong> classes remaining</p><p className="text-sm">Can conservatively skip <strong>{milestone.maximumSkips}</strong></p><p className="text-xs text-black/45">At skip limit: {percent(milestone.projectedMinimum ?? 0)}</p><div className="mt-3 border-t border-black/[0.06] pt-3 text-xs text-black/45"><p>If you attend all → <strong>{percent(milestone.attendAllPercentage ?? 0)}</strong></p><p className="mt-1">If you skip all → <strong>{percent(milestone.skipAllPercentage ?? 0)}</strong></p></div></div>}</section>)}</div><div className="border-t border-black/[0.06] px-5 py-4"><details><summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-forest"><span className="flex items-center gap-2"><CalendarClock size={16} />View upcoming classes ({course.upcomingClasses.length})</span><ChevronDown size={16} /></summary>{course.upcomingClasses.length === 0 ? <p className="mt-4 rounded-xl bg-black/[0.025] p-4 text-sm text-black/40">No dated future classes are stored for this course.</p> : <div className="mt-4 space-y-2">{course.upcomingClasses.map(item => { const skip = canSkipUpcomingClass({ attendedClasses: course.attended, totalClasses: course.total, minimumAttendancePercent: threshold }); return <label key={item.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-black/[0.06] p-3"><input type="checkbox" checked={selected.has(item.id)} onChange={() => toggle(item.id)} className="h-4 w-4 rounded" /><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{item.displayDate} · {item.displayTime}</p><p className="mt-1 flex flex-wrap gap-3 text-xs text-black/40">{item.venue && <span className="flex items-center gap-1"><MapPin size={11} />{item.venue}</span>}{item.slot && <span className="flex items-center gap-1"><Clock3 size={11} />{item.slot}</span>}</p></div><div className="text-right"><p className="text-[10px] font-bold uppercase text-black/35">Skip this</p><p className={skip.safe ? "text-xs font-bold text-emerald-700" : "text-xs font-bold text-red-600"}>{percent(skip.projectedPercentage)} · {skip.safe ? "SAFE" : "DO NOT SKIP"}</p></div></label>; })}</div>}{selected.size > 0 && <div className="mt-4 rounded-2xl bg-forest-soft p-4"><div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-forest/60">Bulk simulation</p><p className="mt-1 text-sm font-semibold">Skipping {selected.size} selected {selected.size === 1 ? "class" : "classes"}</p></div><div className="text-right"><p className="text-xl font-bold text-forest">{percent(bulkScenario.newPercentage)}</p><p className={`text-[10px] font-bold ${bulkStatus === "SAFE" || bulkStatus === "AT_LIMIT" ? "text-emerald-700" : "text-red-600"}`}>{bulkStatus === "SAFE" ? "SAFE" : bulkStatus === "AT_LIMIT" ? "AT LIMIT" : "BELOW THRESHOLD"}</p></div></div><p className="mt-2 text-xs text-forest/65">Simulation only. Attendance and schedule records are unchanged.</p></div>}</details></div><div className="border-t border-black/[0.06] bg-black/[0.012] p-5"><div className="flex flex-col gap-3 sm:flex-row sm:items-end"><label className="flex-1 text-xs font-semibold text-black/50">Plan until a custom date<input type="date" value={untilDate} onChange={event => setUntilDate(event.target.value)} className="mt-1 w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm outline-none focus:border-forest/50" /></label>{untilDate && <div className="rounded-xl bg-white px-4 py-2.5 text-sm"><strong>{customClasses.length}</strong> dated classes · can conservatively skip <strong>{customMaximum.maximumSkips}</strong></div>}</div></div></article>;
}

export function AttendancePlanner({ courses, threshold }: { courses: AttendancePlannerCourseDisplay[]; threshold: number }) {
  return <div className="space-y-5">{courses.map(course => <CoursePlannerCard key={course.id} course={course} threshold={threshold} />)}</div>;
}
