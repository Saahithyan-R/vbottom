import type { EventItem } from "@/lib/types";
import { cn } from "@/lib/utils";

export function CalendarEventItem({ event }: { event: EventItem }) {
  const dot = event.type === "university" ? "bg-emerald-600" : event.type === "meeting" ? "bg-violet-500" : "bg-orange-500";
  return <div className="flex gap-3 rounded-xl border border-black/[0.06] bg-white p-4"><span className={cn("mt-1 h-2.5 w-2.5 shrink-0 rounded-full", dot)} /><div><p className="text-sm font-semibold">{event.title}</p><p className="mt-1 text-xs text-black/45">{event.date} · {event.time} · {event.location}</p></div></div>;
}
