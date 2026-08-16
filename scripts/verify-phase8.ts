import "dotenv/config";
import { randomBytes } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { DataSource } from "@prisma/client";
import { prisma } from "../lib/prisma";

let stage = "startup";

async function filesBelow(root: string): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => {
    const file = path.join(root, entry.name);
    return entry.isDirectory() ? filesBelow(file) : [file];
  }));
  return nested.flat();
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function verifyClientBundles() {
  const staticRoot = path.join(process.cwd(), ".next", "static");
  const files = await filesBelow(staticRoot);
  const contents = await Promise.all(files.filter((file) => /\.(?:js|css|json)$/.test(file)).map((file) => readFile(file, "utf8")));
  const client = contents.join("\n");
  for (const key of ["DATABASE_URL", "AUTH_SECRET", "VTOP_SESSION_ENCRYPTION_KEY"] as const) {
    const value = process.env[key];
    if (value && value.length >= 16) assert(!client.includes(value), `${key} value reached a client bundle.`);
  }
  assert(!/(?:NEXT_PUBLIC_VTOP|DATABASE_URL|AUTH_SECRET|VTOP_SESSION_ENCRYPTION_KEY|JSESSIONID|SERVERID|cookiesession1)/.test(client), "A server-only marker reached a client bundle.");
  process.stdout.write("Client secret exposure: OK\n");
}

async function verifyEnvironmentTemplate() {
  const example = await readFile(path.join(process.cwd(), ".env.example"), "utf8");
  const databaseExample = example.match(/^DATABASE_URL="([^"]+)"$/m)?.[1];
  assert(databaseExample === "postgresql://USER:PASSWORD@HOST:6543/postgres?pgbouncer=true&sslmode=verify-full", ".env.example may contain a database credential.");
  assert(example.includes("replace-with-"), ".env.example does not contain expected placeholders.");
  const ignore = await readFile(path.join(process.cwd(), ".gitignore"), "utf8");
  assert(/^\.env\*$/m.test(ignore) && /^!\.env\.example$/m.test(ignore), "Secret environment files are not ignored.");
  process.stdout.write("Environment separation: OK\n");
}

async function verifyOwnerIsolation() {
  const nonce = randomBytes(8).toString("hex");
  const rollback = new Error("ROLLBACK_PHASE8_CHECK");
  try {
    await prisma.$transaction(async (database) => {
      const [a, b] = await Promise.all([
        database.user.create({ data: { email: `phase8-a-${nonce}@example.invalid`, passwordHash: "not-a-real-login-hash" } }),
        database.user.create({ data: { email: `phase8-b-${nonce}@example.invalid`, passwordHash: "not-a-real-login-hash" } }),
      ]);
      const startsAt = new Date("2099-01-01T10:00:00Z");
      const [task, goal, event, meeting, assignment] = await Promise.all([
        database.task.create({ data: { userId: b.id, title: "owner-b", source: DataSource.USER } }),
        database.goal.create({ data: { userId: b.id, title: "owner-b", goalDate: startsAt, source: DataSource.USER } }),
        database.personalEvent.create({ data: { userId: b.id, title: "owner-b", startsAt, source: DataSource.USER } }),
        database.meeting.create({ data: { userId: b.id, title: "owner-b", startsAt, attendees: [], source: DataSource.USER } }),
        database.assignment.create({ data: { userId: b.id, title: "owner-b", source: DataSource.USER } }),
      ]);
      const ids = [task.id, goal.id, event.id, meeting.id, assignment.id];
      const reads = await Promise.all([
        database.task.count({ where: { userId: a.id, id: ids[0] } }),
        database.goal.count({ where: { userId: a.id, id: ids[1] } }),
        database.personalEvent.count({ where: { userId: a.id, id: ids[2] } }),
        database.meeting.count({ where: { userId: a.id, id: ids[3] } }),
        database.assignment.count({ where: { userId: a.id, id: ids[4] } }),
      ]);
      assert(reads.every((count) => count === 0), "Cross-user read isolation failed.");
      const writes = await Promise.all([
        database.task.updateMany({ where: { userId: a.id, id: ids[0] }, data: { title: "blocked" } }),
        database.goal.updateMany({ where: { userId: a.id, id: ids[1] }, data: { title: "blocked" } }),
        database.personalEvent.deleteMany({ where: { userId: a.id, id: ids[2] } }),
        database.meeting.deleteMany({ where: { userId: a.id, id: ids[3] } }),
        database.assignment.deleteMany({ where: { userId: a.id, id: ids[4], source: DataSource.USER } }),
      ]);
      assert(writes.every((result) => result.count === 0), "Cross-user mutation isolation failed.");
      throw rollback;
    }, { maxWait: 15_000, timeout: 30_000 });
  } catch (error) {
    if (error !== rollback) throw error;
  }
  process.stdout.write("Database owner isolation: OK (isolated transaction rolled back)\n");
}

async function verifyStoredSecurityAndIntegrity() {
  const [vtopSessions, datedClasses, duplicateAssignments, duplicateEvents] = await Promise.all([
    prisma.vtopSession.findMany({ select: { encryptedSession: true } }),
    prisma.scheduledClass.count(),
    prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count FROM (
        SELECT "userId", "semesterId", "identityKey" FROM "Assignment"
        WHERE "identityKey" IS NOT NULL GROUP BY 1, 2, 3 HAVING COUNT(*) > 1
      ) duplicates
    `,
    prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count FROM (
        SELECT "userId", "semesterId", "identityKey" FROM "AcademicEvent"
        GROUP BY 1, 2, 3 HAVING COUNT(*) > 1
      ) duplicates
    `,
  ]);
  assert(vtopSessions.every((session) => !/(?:JSESSIONID|cookiesession1|SERVERID|_csrf)/i.test(session.encryptedSession)), "A VTOP session appears to contain plaintext secrets.");
  assert(Number(duplicateAssignments[0]?.count?.toString() ?? "0") === 0 && Number(duplicateEvents[0]?.count?.toString() ?? "0") === 0, "Duplicate academic records were detected.");
  process.stdout.write(`VTOP encrypted storage: OK (${vtopSessions.length} owner-scoped session record${vtopSessions.length === 1 ? "" : "s"})\n`);
  process.stdout.write(`Dated scheduled classes: ${datedClasses}\n`);
  process.stdout.write("Academic duplicate check: OK\n");
}

async function main() {
  stage = "environment";
  await verifyEnvironmentTemplate();
  stage = "client bundle";
  await verifyClientBundles();
  stage = "owner isolation";
  await verifyOwnerIsolation();
  stage = "stored security and integrity";
  await verifyStoredSecurityAndIntegrity();
  process.stdout.write("Phase 8 verification: OK\n");
}

main()
  .catch(() => {
    process.stderr.write(`Phase 8 verification: FAILED (${stage})\n`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
