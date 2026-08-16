-- CreateTable
CREATE TABLE "VtopSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "authorizedId" TEXT NOT NULL,
    "semesterId" TEXT,
    "encryptedSession" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "lastValidatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VtopSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VtopSession_userId_key" ON "VtopSession"("userId");

-- CreateIndex
CREATE INDEX "VtopSession_expiresAt_idx" ON "VtopSession"("expiresAt");

-- AddForeignKey
ALTER TABLE "VtopSession" ADD CONSTRAINT "VtopSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
