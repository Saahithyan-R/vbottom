import "dotenv/config";
import { prisma } from "../lib/prisma";

async function main() {
  const now = new Date();
  const [sessions, vtopSessions, challenges, rateLimits] = await Promise.all([
    prisma.session.count({ where: { expiresAt: { lte: now } } }),
    prisma.vtopSession.count({ where: { expiresAt: { lte: now } } }),
    prisma.vtopAuthChallenge.count({ where: { expiresAt: { lte: now } } }),
    prisma.rateLimitBucket.count({ where: { expiresAt: { lte: now } } }),
  ]);
  const total = sessions + vtopSessions + challenges + rateLimits;
  if (!process.argv.includes("--apply")) {
    process.stdout.write(`Expired-record cleanup: DRY RUN (${total} eligible records)\n`);
    return;
  }
  await prisma.$transaction([
    prisma.session.deleteMany({ where: { expiresAt: { lte: now } } }),
    prisma.vtopSession.deleteMany({ where: { expiresAt: { lte: now } } }),
    prisma.vtopAuthChallenge.deleteMany({ where: { expiresAt: { lte: now } } }),
    prisma.rateLimitBucket.deleteMany({ where: { expiresAt: { lte: now } } }),
  ]);
  process.stdout.write(`Expired-record cleanup: OK (${total} removed)\n`);
}

main()
  .catch(() => {
    process.stderr.write("Expired-record cleanup: FAILED\n");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
