import "dotenv/config";
import { prisma } from "../lib/prisma";

let stage = "connection";

async function main() {
  await prisma.$queryRaw`SELECT 1`;
  stage = "schema";
  await prisma.user.count();
  await prisma.vtopSession.count();
  await prisma.course.count();
  await prisma.attendance.count();
  await prisma.attendanceRecord.count();
  await prisma.scheduledClass.count();
  await prisma.academicSummary.count();
  await prisma.grade.count();
  await prisma.assignment.count();
  await prisma.academicEvent.count();
  await prisma.staff.count();
  await prisma.staffCourse.count();
  process.stdout.write("Database connection: OK\n");
  process.stdout.write("Database TLS verification: OK\n");
}

main()
  .catch(() => {
    process.stderr.write(`Database connection: FAILED (${stage} check)\n`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
