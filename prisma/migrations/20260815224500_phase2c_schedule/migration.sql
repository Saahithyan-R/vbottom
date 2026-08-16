-- CreateTable
CREATE TABLE "ScheduledClass" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "semesterId" TEXT NOT NULL,
    "courseId" TEXT,
    "providerId" TEXT,
    "identityKey" TEXT NOT NULL,
    "courseCode" TEXT NOT NULL,
    "courseTitle" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "slot" TEXT,
    "venue" TEXT,
    "facultyName" TEXT,
    "courseType" TEXT,
    "source" "DataSource" NOT NULL DEFAULT 'VTOP',
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScheduledClass_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ScheduledClass_userId_semesterId_identityKey_key" ON "ScheduledClass"("userId", "semesterId", "identityKey");

-- CreateIndex
CREATE INDEX "ScheduledClass_userId_startsAt_idx" ON "ScheduledClass"("userId", "startsAt");

-- CreateIndex
CREATE INDEX "ScheduledClass_userId_courseId_startsAt_idx" ON "ScheduledClass"("userId", "courseId", "startsAt");

-- CreateIndex
CREATE INDEX "ScheduledClass_semesterId_idx" ON "ScheduledClass"("semesterId");

-- AddForeignKey
ALTER TABLE "ScheduledClass" ADD CONSTRAINT "ScheduledClass_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduledClass" ADD CONSTRAINT "ScheduledClass_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "Semester"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduledClass" ADD CONSTRAINT "ScheduledClass_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;
