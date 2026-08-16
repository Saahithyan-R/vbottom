import { z } from "zod";
import type { SafeVtopConnection, VtopAuthClient, VtopCredentials, VtopSessionData, VtopSessionStore } from "./types";
import { VtopIntegrationError } from "./types";

const responseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional(),
  cookies: z.unknown().optional(),
  csrf: z.union([z.string(), z.number()]).optional(),
  authorizedID: z.union([z.string(), z.number()]).optional(),
  semesterId: z.union([z.string(), z.number()]).optional(),
}).strict();

function requiredString(value: unknown) {
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number") return String(value);
  return null;
}

function serializeCookies(value: unknown) {
  if (typeof value === "string") return value.trim() || null;
  if (value && typeof value === "object") {
    const serialized = JSON.stringify(value);
    return serialized === "{}" || serialized === "[]" ? null : serialized;
  }
  return null;
}

export async function loginToVtop(
  userId: string,
  credentials: VtopCredentials,
  dependencies: { client: VtopAuthClient; store: VtopSessionStore; now?: () => Date; ttlMinutes?: number },
): Promise<SafeVtopConnection> {
  if (!credentials.username.trim() || !credentials.password) throw new VtopIntegrationError("INVALID_CREDENTIALS");
  const raw = await dependencies.client.login(credentials);
  const parsed = responseSchema.safeParse(raw);
  if (!parsed.success) throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
  if (!parsed.data.success) throw new VtopIntegrationError("INVALID_CREDENTIALS");

  const cookies = serializeCookies(parsed.data.cookies);
  if (!cookies) throw new VtopIntegrationError("MISSING_SESSION");
  const authorizedId = requiredString(parsed.data.authorizedID);
  if (!authorizedId) throw new VtopIntegrationError("MISSING_AUTHORIZED_ID");
  const csrf = requiredString(parsed.data.csrf);
  if (!csrf) throw new VtopIntegrationError("MISSING_CSRF");

  const now = dependencies.now?.() ?? new Date();
  const ttlMinutes = dependencies.ttlMinutes ?? 60;
  const session: VtopSessionData = {
    cookies,
    csrf,
    authorizedId,
    semesterId: requiredString(parsed.data.semesterId) ?? undefined,
    createdAt: now,
    expiresAt: new Date(now.getTime() + ttlMinutes * 60_000),
  };
  await dependencies.store.save(userId, session);
  return { connected: true, authorizedId, semesterId: session.semesterId, expiresAt: session.expiresAt };
}

export async function getActiveVtopSession(
  userId: string,
  store: VtopSessionStore,
  now = new Date(),
): Promise<SafeVtopConnection | null> {
  const session = await store.find(userId);
  if (!session) return null;
  if (session.expiresAt <= now) {
    await store.delete(userId);
    throw new VtopIntegrationError("SESSION_EXPIRED");
  }
  return { connected: true, authorizedId: session.authorizedId, semesterId: session.semesterId, expiresAt: session.expiresAt };
}

export function disconnectVtop(userId: string, store: VtopSessionStore) {
  return store.delete(userId);
}
