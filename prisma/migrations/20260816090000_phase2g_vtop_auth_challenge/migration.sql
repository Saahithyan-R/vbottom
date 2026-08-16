CREATE TABLE "VtopAuthChallenge" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "encryptedPayload" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VtopAuthChallenge_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "VtopAuthChallenge_tokenHash_key" ON "VtopAuthChallenge"("tokenHash");
CREATE INDEX "VtopAuthChallenge_userId_expiresAt_idx" ON "VtopAuthChallenge"("userId", "expiresAt");
CREATE INDEX "VtopAuthChallenge_expiresAt_idx" ON "VtopAuthChallenge"("expiresAt");

ALTER TABLE "VtopAuthChallenge"
ADD CONSTRAINT "VtopAuthChallenge_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
