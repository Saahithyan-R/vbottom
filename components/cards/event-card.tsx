import { MapPin } from "lucide-react";
import type { EventItem } from "@/lib/types";

export function EventCard({ event }: { event: EventItem }) {
  return <article className="flex items-center gap-3 rounded-xl py-2.5"><div className="w-11 shrink-0 rounded-xl bg-forest-soft py-1.5 text-center text-forest"><p className="text-[9px] font-bold tracking-wider">{event.month}</p><p className="text-lg font-bold leading-5">{event.day}</p></div><div className="min-w-0"><h3 className="truncate text-sm font-semibold">{event.title}</h3><p className="mt-1 flex items-center gap-1 text-xs text-black/45"><MapPin size={11} />{event.time} · {event.location}</p></div></article>;
}
