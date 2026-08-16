-- AlterTable
ALTER TABLE "Semester" ADD COLUMN "externalId" TEXT;

-- AlterTable
ALTER TABLE "Course" ADD COLUMN "courseType" TEXT,
ADD COLUMN "category" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Semester_userId_externalId_key" ON "Semester"("userId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "Course_userId_semesterId_externalId_key" ON "Course"("userId", "semesterId", "externalId");

-- Replace the Phase 1 course-code uniqueness with a lookup index because
-- theory/lab components may share a provider course code.
DROP INDEX "Course_userId_semesterId_code_key";
CREATE INDEX "Course_userId_semesterId_code_idx" ON "Course"("userId", "semesterId", "code");
