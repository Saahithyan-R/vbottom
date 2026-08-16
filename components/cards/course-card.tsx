import { Clock3, MapPin } from "lucide-react";
import type { ClassSession } from "@/lib/types";

export function CourseCard({ course }: { course: ClassSession }) {
  return <article className="relative overflow-hidden rounded-xl border border-black/[0.06] bg-[#fafaf7] p-4 pl-5"><span className="absolute inset-y-0 left-0 w-1" style={{ background: course.color }} /><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold text-black/40">{course.code} · {course.type}</p><h3 className="mt-1 text-sm font-bold">{course.name}</h3><p className="mt-1 text-xs text-black/45">{course.faculty}</p></div><p className="whitespace-nowrap text-sm font-bold">{course.startTime}</p></div><div className="mt-3 flex gap-4 text-xs text-black/45"><span className="flex items-center gap-1"><Clock3 size={13} />{course.startTime}–{course.endTime}</span><span className="flex items-center gap-1"><MapPin size={13} />{course.room}</span></div></article>;
}
