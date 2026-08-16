import "dotenv/config";
import { createHmac, randomBytes } from "node:crypto";
import { performance } from "node:perf_hooks";
import { prisma } from "../lib/prisma";

const routes = [
  "/",
  "/attendance",
  "/attendance/planner",
  "/calendar",
  "/schedule",
  "/grades",
  "/gpa-cgpa",
  "/assignments",
  "/staff",
  "/tasks",
  "/settings",
] as const;

async function measureRoute(path: string, cookie: string) {
  const startedAt = performance.now();
  const response = await fetch(`http://localhost:3000${path}`, {
    headers: { cookie },
    redirect: "manual",
  });
  const headersAt = performance.now();
  const body = await response.arrayBuffer();
  const completedAt = performance.now();
  return {
    path,
    status: response.status,
    headersMs: Number((headersAt - startedAt).toFixed(1)),
    totalMs: Number((completedAt - startedAt).toFixed(1)),
    bytes: body.byteLength,
  };
}

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const secret = process.env.AUTH_SECRET;
  if (!email || !secret) throw new Error("Measurement environment is incomplete.");
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) throw new Error("Measurement user is missing.");

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHmac("sha256", secret).update(token).digest("hex");
  await prisma.session.create({ data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + 120_000) } });
  try {
    const cookie = `vbottom_session=${token}`;
    const cold = [];
    const warm = [];
    for (const route of routes) cold.push(await measureRoute(route, cookie));
    for (const route of routes) warm.push(await measureRoute(route, cookie));
    process.stdout.write(`${JSON.stringify({ measuredAt: new Date().toISOString(), cold, warm }, null, 2)}\n`);
  } finally {
    await prisma.session.deleteMany({ where: { tokenHash } });
  }
}

main()
  .catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : "Measurement failed."}\n`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
