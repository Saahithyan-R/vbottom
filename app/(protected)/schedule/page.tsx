import Link from "next/link";
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, Database } from "lucide-react";
import { PageHeading } from "@/components/layout/page-heading";
import { ScheduleClassCard } from "@/components/schedule/schedule-class-card";
import { ScheduleSyncButton } from "@/components/schedule/sync-button";
import { requireUser } from "@/lib/auth/session";
import { getVtopConnectionStateForUser, isVtopScheduleProviderConfigured } from "@/lib/vtop/service";
import { getStoredSchedule, type StoredScheduledClass } from "@/services/schedule-service";
import { updatedLabel } from "@/lib/date-format";

type View = "day" | "week";
const indiaTimeZone = "Asia/Kolkata";

function todayKey() {
  const parts = new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: indiaTimeZone }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

function validDateKey(value: string | undefined) {
  if (!value?.match(/^\d{4}-\d{2}-\d{2}$/)) return todayKey();
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : todayKey();
}

function addDays(dateKey: string, days: number) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function mondayOf(dateKey: string) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  const offset = (date.getUTCDay() + 6) % 7;
  return addDays(dateKey, -offset);
}

function rangeBoundary(dateKey: string) {
  return new Date(`${dateKey}T00:00:00+05:30`);
}

function entryDateKey(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: indiaTimeZone }).formatToParts(date);
  const value = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

const dayHeading = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ view?: string; date?: string }> }) {
  const user = await requireUser();
  const params = await searchParams;
  const view: View = params.view === "day" ? "day" : "week";
  const selectedDate = validDateKey(params.date);
  const firstDate = view === "week" ? mondayOf(selectedDate) : selectedDate;
  const dayCount = view === "week" ? 7 : 1;
  const nextDate = addDays(firstDate, dayCount);
  let schedule;
  let connectionState;
  try {
    [schedule, connectionState] = await Promise.all([
      getStoredSchedule(user.id, { from: rangeBoundary(firstDate), to: rangeBoundary(nextDate) }),
      getVtopConnectionStateForUser(user.id),
    ]);
  } catch {
    return <><PageHeading title="Schedule" description="Your synchronized university timetable." /><div className="panel p-8 text-center"><Database className="mx-auto text-red-500" /><h2 className="mt-4 font-bold">Schedule database unavailable</h2><p className="mt-2 text-sm text-black/45">Your timetable could not be loaded. Please try again later.</p></div></>;
  }

  const providerConfigured = isVtopScheduleProviderConfigured();
  const dates = Array.from({ length: dayCount }, (_, index) => addDays(firstDate, index));
  const entriesByDate = new Map<string, StoredScheduledClass[]>();
  for (const entry of schedule.entries) {
    const key = entryDateKey(entry.startsAt);
    entriesByDate.set(key, [...(entriesByDate.get(key) ?? []), entry]);
  }
  const shift = view === "week" ? 7 : 1;
  const hrefFor = (date: string, selectedView = view) => `/schedule?view=${selectedView}&date=${date}`;

  return <><PageHeading title="Schedule" description="Your university timetable." action={<ScheduleSyncButton disabled={!providerConfigured || connectionState.status !== "connected"} />} />
    {providerConfigured && connectionState.status !== "connected" && <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"><AlertTriangle size={18} className="mt-0.5 shrink-0" /><span>Connect VTOP before refreshing your schedule. <Link className="font-bold underline" href="/settings#academic-integration">Open Settings</Link>.</span></div>}
    <section className="panel mb-6 flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-center gap-2"><Link aria-label={`Previous ${view}`} href={hrefFor(addDays(firstDate, -shift))} className="grid min-h-11 min-w-11 place-items-center rounded-xl border border-black/[0.08] text-black/50 hover:bg-black/[0.03]"><ChevronLeft size={18} /></Link><div className="min-w-44 text-center"><p className="text-sm font-bold">{view === "day" ? dayHeading.format(new Date(`${firstDate}T12:00:00Z`)) : `${dayHeading.format(new Date(`${firstDate}T12:00:00Z`))} – ${dayHeading.format(new Date(`${addDays(firstDate, 6)}T12:00:00Z`))}`}</p><p className="mt-1 text-xs text-black/40">{updatedLabel(schedule.lastSyncedAt)}</p></div><Link aria-label={`Next ${view}`} href={hrefFor(addDays(firstDate, shift))} className="grid min-h-11 min-w-11 place-items-center rounded-xl border border-black/[0.08] text-black/50 hover:bg-black/[0.03]"><ChevronRight size={18} /></Link></div><div className="flex rounded-xl bg-black/[0.04] p-1"><Link href={hrefFor(selectedDate, "day")} className={view === "day" ? "flex min-h-10 items-center rounded-lg bg-white px-4 text-xs font-bold text-forest shadow-sm" : "flex min-h-10 items-center rounded-lg px-4 text-xs font-semibold text-black/45"}>Day</Link><Link href={hrefFor(selectedDate, "week")} className={view === "week" ? "flex min-h-10 items-center rounded-lg bg-white px-4 text-xs font-bold text-forest shadow-sm" : "flex min-h-10 items-center rounded-lg px-4 text-xs font-semibold text-black/45"}>Week</Link></div></section>
    {schedule.entries.length === 0 ? <div className="panel p-10 text-center"><CalendarDays className="mx-auto text-black/25" /><h2 className="mt-4 font-bold">No classes in this {view}</h2><p className="mt-2 text-sm text-black/45">Choose another date or sync your schedule after connecting VTOP.</p></div> : <div className={view === "week" ? "grid gap-4 xl:grid-cols-7" : "mx-auto max-w-3xl"}>{dates.map(date => { const entries = entriesByDate.get(date) ?? []; return <section key={date} className="panel min-h-64 p-4"><div className="mb-4 flex items-center justify-between"><h2 className="font-bold">{dayHeading.format(new Date(`${date}T12:00:00Z`))}</h2><span className="text-xs text-black/35">{entries.length} {entries.length === 1 ? "class" : "classes"}</span></div><div className="space-y-3">{entries.length ? entries.map(entry => <ScheduleClassCard key={entry.id} entry={entry} />) : <p className="rounded-xl border border-dashed border-black/10 px-3 py-8 text-center text-xs text-black/30">No classes</p>}</div></section>; })}</div>}
  </>;
}
