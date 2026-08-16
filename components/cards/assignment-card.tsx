import { CalendarClock } from "lucide-react";
import type { AssignmentItem } from "@/lib/types";
import { cn } from "@/lib/utils";

export function AssignmentCard({ assignment }: { assignment: AssignmentItem }) {
  const pill = assignment.priority === "high" ? "bg-red-50 text-red-600" : assignment.priority === "medium" ? "bg-amber-50 text-amber-700" : "bg-blue-50 text-blue-600";
  return <article className="flex items-center gap-3 rounded-xl border border-black/[0.06] p-3.5"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f0f2eb] text-forest"><CalendarClock size={17} /></span><div className="min-w-0 flex-1"><h3 className="truncate text-sm font-semibold">{assignment.title}</h3><p className="mt-0.5 text-xs text-black/45">{assignment.courseCode} · {assignment.dueLabel}</p></div><span className={cn("rounded-full px-2 py-1 text-[10px] font-bold capitalize", pill)}>{assignment.priority}</span></article>;
}
