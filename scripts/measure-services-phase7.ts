import "dotenv/config";
import { performance } from "node:perf_hooks";
import { prisma } from "../lib/prisma";

async function timed(name: string, operation: () => Promise<unknown>) {
  const startedAt = performance.now();
  await operation();
  return { name, milliseconds: Number((performance.now() - startedAt).toFixed(1)) };
}

async function main() {
  const user = await prisma.user.findFirst({ select: { id: true } });
  if (!user) throw new Error("Measurement user is missing.");
  const [
    { getDashboardData, getAssignments },
    { getTasks, getGoals, getEvents },
    { getAcademicSummary, getAcademicResults },
    { getStoredAttendance },
    { getAttendancePlannerData },
    { getStoredSchedule },
    { getCalendarItems, getUpcomingCalendarItems, getCalendarCourseOptions },
    { getStaffDirectory, getAcademicCalendarLastSyncedAt },
    { getVtopConnectionForUser },
  ] = await Promise.all([
    import("../services/academic-service"),
    import("../services/productivity-service"),
    import("../services/grades-service"),
    import("../services/attendance-service"),
    import("../services/attendance-planner-service"),
    import("../services/schedule-service"),
    import("../services/calendar-service"),
    import("../services/foundation-service"),
    import("../lib/vtop/service"),
  ]);
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const weekEnd = new Date(now.getTime() + 7 * 86_400_000);

  const operations = [
    ["dashboard", () => Promise.all([getDashboardData(user.id), getTasks(user.id), getGoals(user.id), getEvents(user.id), getAssignments(user.id), getAcademicSummary(user.id)])],
    ["attendance", () => getStoredAttendance(user.id)],
    ["attendance-planner", () => getAttendancePlannerData(user.id)],
    ["schedule", () => getStoredSchedule(user.id, { from: now, to: weekEnd })],
    ["grades-and-gpa", () => getAcademicResults(user.id)],
    ["calendar", () => Promise.all([getCalendarItems(user.id, { from: monthStart, to: monthEnd }), getUpcomingCalendarItems(user.id, now, 7), getCalendarCourseOptions(user.id), getAcademicCalendarLastSyncedAt(user.id)])],
    ["assignments", () => Promise.all([getAssignments(user.id), getCalendarCourseOptions(user.id)])],
    ["staff", () => getStaffDirectory(user.id)],
    ["settings", () => getVtopConnectionForUser(user.id)],
  ] as const;

  const first = [];
  const second = [];
  for (const [name, operation] of operations) first.push(await timed(name, operation));
  for (const [name, operation] of operations) second.push(await timed(name, operation));
  process.stdout.write(`${JSON.stringify({ first, second }, null, 2)}\n`);
}

main()
  .catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : "Measurement failed."}\n`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
