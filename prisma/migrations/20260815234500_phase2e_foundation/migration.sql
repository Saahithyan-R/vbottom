-- CreateEnum
CREATE TYPE "AcademicEventKind" AS ENUM ('CAT_1', 'CAT_2', 'FAT', 'HOLIDAY', 'UNIVERSITY_EVENT', 'ACADEMIC_DEADLINE', 'OTHER');

-- AlterTable
ALTER TABLE "Assignment" ADD COLUMN "semesterId" TEXT,
ADD COLUMN "identityKey" TEXT,
ADD COLUMN "dueAllDay" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "syncedAt" TIMESTAMP(3);

-- Replace the old nullable course/provider uniqueness with owner-scoped sync identity.
DROP INDEX "Assignment_courseId_externalId_key";
CREATE UNIQUE INDEX "Assignment_userId_semesterId_identityKey_key" ON "Assignment"("userId", "semesterId", "identityKey");
CREATE INDEX "Assignment_userId_semesterId_source_idx" ON "Assignment"("userId", "semesterId", "source");

-- CreateTable
CREATE TABLE "AcademicEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "semesterId" TEXT NOT NULL,
    "externalId" TEXT,
    "identityKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3),
    "allDay" BOOLEAN NOT NULL DEFAULT false,
    "kind" "AcademicEventKind" NOT NULL DEFAULT 'OTHER',
    "category" TEXT,
    "source" "DataSource" NOT NULL DEFAULT 'VTOP',
    "syncedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AcademicEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Staff" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "externalId" TEXT,
    "identityKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "department" TEXT,
    "designation" TEXT,
    "source" "DataSource" NOT NULL DEFAULT 'VTOP',
    "syncedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Staff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffCourse" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "semesterId" TEXT NOT NULL,
    "courseId" TEXT,
    "identityKey" TEXT NOT NULL,
    "courseCode" TEXT,
    "courseTitle" TEXT,
    "source" "DataSource" NOT NULL DEFAULT 'VTOP',
    "syncedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "StaffCourse_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AcademicEvent_userId_semesterId_identityKey_key" ON "AcademicEvent"("userId", "semesterId", "identityKey");
CREATE INDEX "AcademicEvent_userId_startsAt_idx" ON "AcademicEvent"("userId", "startsAt");
CREATE INDEX "AcademicEvent_userId_semesterId_kind_idx" ON "AcademicEvent"("userId", "semesterId", "kind");
CREATE UNIQUE INDEX "Staff_userId_identityKey_key" ON "Staff"("userId", "identityKey");
CREATE INDEX "Staff_userId_name_idx" ON "Staff"("userId", "name");
CREATE UNIQUE INDEX "StaffCourse_userId_staffId_semesterId_identityKey_key" ON "StaffCourse"("userId", "staffId", "semesterId", "identityKey");
CREATE INDEX "StaffCourse_userId_semesterId_idx" ON "StaffCourse"("userId", "semesterId");
CREATE INDEX "StaffCourse_courseId_idx" ON "StaffCourse"("courseId");

ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "Semester"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AcademicEvent" ADD CONSTRAINT "AcademicEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AcademicEvent" ADD CONSTRAINT "AcademicEvent_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "Semester"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Staff" ADD CONSTRAINT "Staff_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffCourse" ADD CONSTRAINT "StaffCourse_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffCourse" ADD CONSTRAINT "StaffCourse_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffCourse" ADD CONSTRAINT "StaffCourse_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "Semester"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffCourse" ADD CONSTRAINT "StaffCourse_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- The assignment-course relationship now preserves assignments if a course is removed.
ALTER TABLE "Assignment" DROP CONSTRAINT "Assignment_courseId_fkey";
ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;
