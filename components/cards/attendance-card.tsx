import type { AttendanceItem } from "@/lib/types";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export function AttendanceCard({ item }: { item: AttendanceItem }) {
  const color = item.status === "safe" ? "text-emerald-700" : item.status === "warning" ? "text-amber-700" : "text-red-600";
  const bar = item.status === "safe" ? "bg-emerald-600" : item.status === "warning" ? "bg-amber-500" : "bg-red-500";
  return <article className="rounded-xl border border-black/[0.06] p-4"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold text-black/40">{item.code}</p><h3 className="mt-1 text-sm font-semibold">{item.name}</h3></div><span className={cn("text-lg font-bold", color)}>{item.percentage}%</span></div><Progress value={item.percentage} className="mt-4" indicatorClassName={bar} /><p className="mt-2 text-xs text-black/40">{item.attended} of {item.total} classes attended</p></article>;
}
