import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { decryptVtopSession, encryptVtopSession } from "./crypto";
import type { VtopSessionData, VtopSessionStore } from "./types";
import { VtopIntegrationError } from "./types";

const secretsSchema = z.object({ cookies: z.string().min(1), csrf: z.string().min(1) });

export const vtopSessionStore: VtopSessionStore = {
  async save(userId, session) {
    const encryptedSession = encryptVtopSession(userId, JSON.stringify({ cookies: session.cookies, csrf: session.csrf }));
    await prisma.vtopSession.upsert({
      where: { userId },
      create: { userId, authorizedId: session.authorizedId, semesterId: session.semesterId, encryptedSession, createdAt: session.createdAt, expiresAt: session.expiresAt },
      update: { authorizedId: session.authorizedId, semesterId: session.semesterId, encryptedSession, createdAt: session.createdAt, expiresAt: session.expiresAt, lastValidatedAt: session.createdAt },
    });
  },
  async find(userId): Promise<VtopSessionData | null> {
    const record = await prisma.vtopSession.findUnique({ where: { userId } });
    if (!record) return null;
    try {
      const secrets = secretsSchema.parse(JSON.parse(decryptVtopSession(userId, record.encryptedSession)));
      return { ...secrets, authorizedId: record.authorizedId, semesterId: record.semesterId ?? undefined, createdAt: record.createdAt, expiresAt: record.expiresAt };
    } catch (error) {
      if (error instanceof VtopIntegrationError && error.code === "NOT_CONFIGURED") throw error;
      await prisma.vtopSession.deleteMany({ where: { userId } });
      throw new VtopIntegrationError("INVALID_SESSION");
    }
  },
  async delete(userId) {
    await prisma.vtopSession.deleteMany({ where: { userId } });
  },
};
