import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { PageHeading } from "@/components/layout/page-heading";
import { UnifiedCalendar } from "@/components/calendar/unified-calendar";
import { UpcomingCalendar } from "@/components/calendar/upcoming-calendar";
import { IntegrationSyncButton } from "@/components/integrations/sync-button";
import { requireUser } from "@/lib/auth/session";
import { APP_TIME_ZONE, calendarRange, indiaTime, isDateKey, todayDateKey, type CalendarView } from "@/lib/calendar/date-time";
import type { CalendarDisplayItem } from "@/lib/calendar/types";
import { getVtopConnectionStateForUser, isVtopCalendarProviderConfigured } from "@/lib/vtop/service";
import { calendarItemDateKey, getCalendarCourseOptions, getCalendarPageItems, type CalendarItem } from "@/services/calendar-service";
import { getAcademicCalendarLastSyncedAt } from "@/services/foundation-service";
import { updatedLabel } from "@/lib/date-format";

function displayDate(item: CalendarItem) {
  return item.startsAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(item.allDay ? { timeZone: "UTC" } : { timeZone: APP_TIME_ZONE }) });
}

function serialize(item: CalendarItem): CalendarDisplayItem {
  const startTime = item.allDay ? "" : indiaTime(item.startsAt);
  const endTime = item.endsAt && !item.allDay ? indiaTime(item.endsAt) : "";
  return {
    ...item,
    startsAt: item.startsAt.toISOString(),
    endsAt: item.endsAt?.toISOString(),
    dateKey: calendarItemDateKey(item),
    startTime,
    endTime,
    displayDate: displayDate(item),
    displayTime: item.allDay ? "All day" : endTime ? `${startTime}–${endTime}` : startTime,
  };
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ view?: string; date?: string }> }) {
  const user = await requireUser();
  const query = await searchParams;
  const view: CalendarView = query.view === "week" || query.view === "day" ? query.view : "month";
  const anchorDate = query.date && isDateKey(query.date) ? query.date : todayDateKey();
  const range = calendarRange(view, anchorDate);
  const [calendar, courses, connection, lastSyncedAt] = await Promise.all([
    getCalendarPageItems(user.id, range, new Date(), 7),
    getCalendarCourseOptions(user.id),
    getVtopConnectionStateForUser(user.id),
    getAcademicCalendarLastSyncedAt(user.id),
  ]);
  const { items, upcoming } = calendar;
  const configured = isVtopCalendarProviderConfigured();
  const canSync = configured && connection.status === "connected";
  return <><PageHeading title="Calendar" description="Classes, academic dates, deadlines, and personal plans in one place." action={<div className="flex flex-col items-start gap-2 sm:items-end"><IntegrationSyncButton operation="calendar" disabled={!canSync} /><p className="text-xs text-black/40">{updatedLabel(lastSyncedAt)}</p></div>} />
    {connection.status !== "connected" && <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"><AlertTriangle size={18} className="mt-3 shrink-0" /><span>Connect VTOP to refresh university calendar records. Existing synchronized and personal items remain available. <Link className="inline-flex min-h-11 items-center font-bold underline" href="/settings#academic-integration">Open Settings</Link>.</span></div>}
    {!configured && connection.status === "connected" && <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">Calendar sync is currently unavailable.</div>}
    <UnifiedCalendar items={items.map(serialize)} courses={courses} view={view} anchorDate={anchorDate} startKey={range.startKey} endKey={range.endKey} /><div className="mt-6 max-w-xl"><UpcomingCalendar items={upcoming.map(serialize)} /></div></>;
}
