import { BookOpen, Clock3, MapPin, UserRound } from "lucide-react";
import type { StoredScheduledClass } from "@/services/schedule-service";

const timeFormatter = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export function ScheduleClassCard({ entry }: { entry: StoredScheduledClass }) {
  return <article className="rounded-2xl border border-black/[0.06] bg-white p-4 shadow-[0_8px_24px_rgba(19,52,43,0.04)]"><div className="flex items-start justify-between gap-3"><span className="rounded-lg bg-forest/10 px-2 py-1 text-[11px] font-bold text-forest">{entry.code}</span>{entry.slot && <span className="text-[11px] font-semibold text-black/35">{entry.slot}</span>}</div><h3 className="mt-3 text-sm font-bold leading-snug">{entry.title}</h3><div className="mt-3 space-y-2 text-xs text-black/50"><p className="flex items-center gap-2 font-semibold text-black/65"><Clock3 size={13} className="text-forest" />{timeFormatter.format(entry.startsAt)} – {timeFormatter.format(entry.endsAt)}</p>{entry.venue && <p className="flex items-center gap-2"><MapPin size={13} />{entry.venue}</p>}{entry.faculty && <p className="flex items-center gap-2"><UserRound size={13} />{entry.faculty}</p>}{entry.courseType && <p className="flex items-center gap-2"><BookOpen size={13} />{entry.courseType}</p>}</div></article>;
}
