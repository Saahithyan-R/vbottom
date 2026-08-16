-- AlterTable
ALTER TABLE "Semester" ADD COLUMN "academicPeriod" TEXT,
ADD COLUMN "creditsEarned" DECIMAL(6,1),
ADD COLUMN "creditsRequired" DECIMAL(6,1),
ADD COLUMN "syncedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "AcademicSummary" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "creditsRequired" DECIMAL(6,1),
    "creditsEarned" DECIMAL(6,1),
    "cgpa" DECIMAL(4,2),
    "source" "DataSource" NOT NULL DEFAULT 'VTOP',
    "syncedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AcademicSummary_pkey" PRIMARY KEY ("id")
);

-- AlterTable: add ownership and stable identity to existing grade rows.
ALTER TABLE "Grade" ADD COLUMN "userId" TEXT,
ADD COLUMN "semesterId" TEXT,
ADD COLUMN "identityKey" TEXT,
ADD COLUMN "courseCode" TEXT,
ADD COLUMN "courseTitle" TEXT,
ADD COLUMN "credits" DECIMAL(3,1),
ADD COLUMN "syncedAt" TIMESTAMP(3);

UPDATE "Grade" AS grade
SET "userId" = course."userId",
    "semesterId" = course."semesterId",
    "identityKey" = 'legacy:' || grade."id",
    "courseCode" = course."code",
    "courseTitle" = course."name",
    "credits" = course."credits"
FROM "Course" AS course
WHERE grade."courseId" = course."id";

ALTER TABLE "Grade" ALTER COLUMN "userId" SET NOT NULL,
ALTER COLUMN "semesterId" SET NOT NULL,
ALTER COLUMN "identityKey" SET NOT NULL,
ALTER COLUMN "courseCode" SET NOT NULL,
ALTER COLUMN "courseTitle" SET NOT NULL;

-- Replace nullable provider-ID uniqueness with an owner/semester identity key.
DROP INDEX "Grade_courseId_externalId_key";

-- CreateIndex
CREATE UNIQUE INDEX "AcademicSummary_userId_key" ON "AcademicSummary"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Grade_userId_semesterId_identityKey_key" ON "Grade"("userId", "semesterId", "identityKey");

-- CreateIndex
CREATE INDEX "Grade_userId_semesterId_idx" ON "Grade"("userId", "semesterId");

-- AddForeignKey
ALTER TABLE "AcademicSummary" ADD CONSTRAINT "AcademicSummary_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Grade" ADD CONSTRAINT "Grade_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Grade" ADD CONSTRAINT "Grade_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "Semester"("id") ON DELETE CASCADE ON UPDATE CASCADE;
