export const APP_TIME_ZONE = "Asia/Kolkata";
export const APP_TIME_ZONE_LABEL = "IST";
const INDIA_OFFSET_MINUTES = 330;
const dateKeyPattern = /^(\d{4})-(\d{2})-(\d{2})$/;
const timePattern = /^(\d{2}):(\d{2})$/;

function dateFromKey(dateKey: string) {
  const match = dateKey.match(dateKeyPattern);
  if (!match) throw new Error("Invalid date.");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) throw new Error("Invalid date.");
  return date;
}

export function isDateKey(value: string): boolean {
  try { dateFromKey(value); return true; } catch { return false; }
}

export function addDaysToDateKey(dateKey: string, days: number) {
  const date = dateFromKey(dateKey);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function parseIndiaDateTime(dateKey: string, time?: string) {
  const date = dateFromKey(dateKey);
  let hours = 0;
  let minutes = 0;
  if (time) {
    const match = time.match(timePattern);
    if (!match) throw new Error("Invalid time.");
    hours = Number(match[1]);
    minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) throw new Error("Invalid time.");
  }
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hours, minutes) - INDIA_OFFSET_MINUTES * 60_000);
}

export function parseAllDayDate(dateKey: string) {
  return dateFromKey(dateKey);
}

export function parseIndiaDateTimeInput(value: string) {
  const [dateKey, time] = value.split("T");
  if (!dateKey || !time) throw new Error("Invalid date and time.");
  return parseIndiaDateTime(dateKey, time.slice(0, 5));
}

function indiaParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  return Object.fromEntries(parts.map(part => [part.type, part.value]));
}

export function indiaDateKey(date: Date, allDay = false) {
  if (allDay) return date.toISOString().slice(0, 10);
  const parts = indiaParts(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function indiaTime(date: Date) {
  const parts = indiaParts(date);
  return `${parts.hour}:${parts.minute}`;
}

export function todayDateKey(now = new Date()) {
  return indiaDateKey(now);
}

export type CalendarView = "month" | "week" | "day";

export function calendarRange(view: CalendarView, anchorDateKey: string) {
  const anchor = dateFromKey(anchorDateKey);
  let startKey: string;
  let endKey: string;
  if (view === "month") {
    startKey = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1)).toISOString().slice(0, 10);
    endKey = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
  } else if (view === "week") {
    const mondayOffset = (anchor.getUTCDay() + 6) % 7;
    startKey = addDaysToDateKey(anchorDateKey, -mondayOffset);
    endKey = addDaysToDateKey(startKey, 7);
  } else {
    startKey = anchorDateKey;
    endKey = addDaysToDateKey(anchorDateKey, 1);
  }
  return { startKey, endKey, from: parseIndiaDateTime(startKey), to: parseIndiaDateTime(endKey) };
}

export function shiftCalendarAnchor(view: CalendarView, anchorDateKey: string, direction: -1 | 1) {
  const anchor = dateFromKey(anchorDateKey);
  if (view === "day") return addDaysToDateKey(anchorDateKey, direction);
  if (view === "week") return addDaysToDateKey(anchorDateKey, direction * 7);
  anchor.setUTCMonth(anchor.getUTCMonth() + direction);
  return anchor.toISOString().slice(0, 10);
}
