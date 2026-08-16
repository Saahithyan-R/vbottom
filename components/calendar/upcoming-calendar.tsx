import { CalendarClock } from "lucide-react";
import type { CalendarDisplayItem } from "@/lib/calendar/types";

export function UpcomingCalendar({ items, title = "Upcoming" }: { items: CalendarDisplayItem[]; title?: string }) {
  return (
    <section className="panel p-5">
      <div className="flex items-center gap-2"><CalendarClock size={17} className="text-forest" /><h2 className="font-bold">{title}</h2></div>
      {items.length === 0 ? <p className="mt-4 text-sm text-black/40">Nothing upcoming.</p> : (
        <div className="mt-4 space-y-1">
          {items.map(item => (
            <div key={item.id} className="flex items-start gap-3 rounded-xl px-2 py-2.5 hover:bg-black/[0.025]">
              <div className="w-16 shrink-0 text-xs font-semibold text-black/45">{item.displayDate}</div>
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{item.title}</p><p className="mt-0.5 text-xs text-black/40">{item.allDay ? "All day" : item.displayTime} · {item.type.replaceAll("_", " ").toLowerCase()}</p></div>
              <span className={item.source === "VTOP" ? "rounded-md bg-forest-soft px-1.5 py-0.5 text-[9px] font-bold text-forest" : "rounded-md bg-sky-50 px-1.5 py-0.5 text-[9px] font-bold text-sky-700"}>{item.source}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
