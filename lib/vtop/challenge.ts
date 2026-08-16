import "server-only";
import { prisma } from "@/lib/prisma";
import type { VtopAuthChallengeStore } from "./types";

export const vtopAuthChallengeStore: VtopAuthChallengeStore = {
  async save(userId, tokenHash, encryptedPayload, expiresAt) {
    await prisma.$transaction([
      prisma.vtopAuthChallenge.deleteMany({ where: { userId } }),
      prisma.vtopAuthChallenge.create({ data: { userId, tokenHash, encryptedPayload, expiresAt } }),
    ]);
  },

  async consume(userId, tokenHash, now) {
    return prisma.$transaction(async tx => {
      const challenge = await tx.vtopAuthChallenge.findFirst({ where: { userId, tokenHash } });
      if (!challenge) return null;
      await tx.vtopAuthChallenge.delete({ where: { id: challenge.id } });
      return challenge.expiresAt > now ? challenge.encryptedPayload : null;
    });
  },

  async deleteForUser(userId) {
    await prisma.vtopAuthChallenge.deleteMany({ where: { userId } });
  },
};
