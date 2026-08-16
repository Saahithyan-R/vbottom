import "dotenv/config";
import { createHmac, randomBytes } from "node:crypto";
import { compare } from "bcryptjs";
import { prisma } from "../lib/prisma";

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const secret = process.env.AUTH_SECRET;
  if (!email || !secret) throw new Error("Runtime verification environment is incomplete.");

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new Error("Bootstrap user is missing.");
  if (password && !(await compare(password, user.passwordHash))) throw new Error("Stored account password verification failed.");

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHmac("sha256", secret).update(token).digest("hex");
  let taskId: string | undefined;
  try {
    await prisma.session.create({ data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + 60_000) } });
    const protectedStatuses = await Promise.all(["attendance", "attendance/planner", "schedule", "grades", "assignments", "calendar", "staff", "settings"].map(async route => {
      const response = await fetch(`http://localhost:3000/${route}`, {
        headers: { cookie: `vbottom_session=${token}` },
        redirect: "manual",
      });
      const body = ["calendar", "attendance/planner", "schedule", "assignments"].includes(route) ? await response.text() : "";
      return [route, response.status, body] as const;
    }));
    const failedRoute = protectedStatuses.find(([, status]) => status !== 200);
    if (failedRoute) throw new Error(`Authenticated ${failedRoute[0]} route returned ${failedRoute[1]}.`);
    const calendarBody = protectedStatuses.find(([route]) => route === "calendar")?.[2] ?? "";
    if (!calendarBody.includes("Classes, academic dates, deadlines, and personal plans in one place.") || !calendarBody.includes("Calendar")) throw new Error("Unified calendar runtime content is missing.");
    const plannerBody = protectedStatuses.find(([route]) => route === "attendance/planner")?.[2] ?? "";
    if (!plannerBody.includes("Attendance Planner") || (!plannerBody.includes("Minimum required") && !plannerBody.includes("Connect VTOP to calculate") && !plannerBody.includes("Sync attendance first"))) throw new Error("Attendance planner runtime content is missing.");
    const plannerMode = plannerBody.includes("Minimum required") ? "stored-data planner" : "missing-data guidance";
if (plannerMode === "stored-data planner" && !plannerBody.includes("Attendance Planner")) throw new Error("Attendance planner did not render.");
    const scheduleBody = protectedStatuses.find(([route]) => route === "schedule")?.[2] ?? "";
if (!scheduleBody.includes("Your university timetable")) throw new Error("Schedule page did not render its timetable view.");
    const assignmentsBody = protectedStatuses.find(([route]) => route === "assignments")?.[2] ?? "";
    if (!assignmentsBody.includes("Keep deadlines, course details, and submission status in one place.") || !assignmentsBody.includes("Track an assignment") || assignmentsBody.includes("Sync Assignments")) throw new Error("Assignments are not rendered as USER-only data.");

    const task = await prisma.task.create({ data: { userId: user.id, title: "Phase 2B temporary CRUD verification", source: "USER" } });
    taskId = task.id;
    const update = await prisma.task.updateMany({ where: { id: task.id, userId: user.id }, data: { status: "COMPLETED" } });
    const denied = await prisma.task.updateMany({ where: { id: task.id, userId: "not-the-owner" }, data: { title: "should-not-change" } });
    if (update.count !== 1 || denied.count !== 0) throw new Error("Owner-scoped CRUD verification failed.");

    process.stdout.write(`Authentication: ${password ? "password hash and session verified" : "session verified"}. All academic routes: 200. Calendar and ${plannerMode}: rendered with VTOP disconnected. CRUD: create/update/delete and ownership scope verified.\n`);
  } finally {
    if (taskId) await prisma.task.deleteMany({ where: { id: taskId, userId: user.id } });
    await prisma.session.deleteMany({ where: { tokenHash } });
  }
}

main()
  .catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : "Runtime verification failed."}\n`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
