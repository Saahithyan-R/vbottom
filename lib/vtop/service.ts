import "server-only";
import { vtopAuthChallengeStore } from "./challenge";
import { disconnectVtop, getActiveVtopSession } from "./core";
import { assertVtopEncryptionConfigured } from "./crypto";
import { beginDirectVtopLogin, completeDirectVtopLogin } from "./direct-auth";
import { createVtopProvider } from "./providers/vtop";
import { vtopSessionStore } from "./session";
import type { VtopSessionStore } from "./types";
import { VtopIntegrationError } from "./types";

export function beginVtopConnectionForUser(userId: string, username: string, password: string) {
  assertVtopEncryptionConfigured();
  return beginDirectVtopLogin(userId, { username, password }, { client: createVtopProvider(), challenges: vtopAuthChallengeStore });
}

export function completeVtopConnectionForUser(userId: string, challengeToken: string, captchaAnswer: string) {
  assertVtopEncryptionConfigured();
  return completeDirectVtopLogin(userId, { challengeToken, captchaAnswer }, {
    client: createVtopProvider(),
    challenges: vtopAuthChallengeStore,
    sessions: vtopSessionStore,
  });
}

export async function getVtopConnectionForUser(userId: string) {
  try {
    return await getActiveVtopSession(userId, vtopSessionStore);
  } catch {
    return null;
  }
}

export async function requireVtopConnectionForUser(userId: string) {
  const connection = await getActiveVtopSession(userId, vtopSessionStore);
  if (!connection) throw new VtopIntegrationError("CONNECTION_REQUIRED");
  return connection;
}

export async function getVtopConnectionStateForUser(userId: string) {
  try {
    const connection = await getActiveVtopSession(userId, vtopSessionStore);
    return connection ? { status: "connected" as const, connection } : { status: "missing" as const };
  } catch (error) {
    if (error instanceof VtopIntegrationError && error.code === "SESSION_EXPIRED") return { status: "expired" as const };
    return { status: "invalid" as const };
  }
}

export async function disconnectVtopForUser(userId: string) {
  await Promise.all([disconnectVtop(userId, vtopSessionStore), vtopAuthChallengeStore.deleteForUser(userId)]);
}

export async function requireVtopSessionForUser(userId: string) {
  try {
    let session = await vtopSessionStore.find(userId);
    if (!session) throw new VtopIntegrationError("CONNECTION_REQUIRED");
    if (session.expiresAt <= new Date()) throw new VtopIntegrationError("SESSION_EXPIRED");
    if (!session.semesterId) {
      const semesterId = await createVtopProvider().resolveSemester(session);
      session = { ...session, semesterId };
      await vtopSessionStore.save(userId, session);
    }
    return session;
  } catch (error) {
    if (isExpiredProviderSession(error)) {
      await vtopSessionStore.delete(userId);
      throw new VtopIntegrationError("SESSION_EXPIRED");
    }
    throw error;
  }
}

export async function verifyVtopSessionForUser(userId: string) {
  return withVtopSessionExpiryHandling(userId, async () => {
    const session = await requireVtopSessionForUser(userId);
    const refreshed = await createVtopProvider().verifySession(session);
    if (refreshed.csrf && refreshed.csrf !== session.csrf) {
      await vtopSessionStore.save(userId, { ...session, csrf: refreshed.csrf });
    }
    return { connected: true as const, authorizedId: session.authorizedId, semesterId: session.semesterId, expiresAt: session.expiresAt };
  });
}

function isExpiredProviderSession(error: unknown) {
  return error instanceof VtopIntegrationError
    && (error.code === "SESSION_EXPIRED" || error.code === "INVALID_SESSION");
}

export async function withVtopSessionExpiryHandlingWithStore<T>(
  userId: string,
  operation: () => Promise<T>,
  store: Pick<VtopSessionStore, "delete">,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (isExpiredProviderSession(error)) {
      await store.delete(userId);
      throw new VtopIntegrationError("SESSION_EXPIRED");
    }
    throw error;
  }
}

export function withVtopSessionExpiryHandling<T>(userId: string, operation: () => Promise<T>): Promise<T> {
  return withVtopSessionExpiryHandlingWithStore(userId, operation, vtopSessionStore);
}

function directProviderConfigured() {
  return (process.env.VTOP_PROVIDER?.trim() || "direct") === "direct" && Boolean(process.env.VTOP_BASE_URL?.trim());
}

export function isVtopAttendanceProviderConfigured() {
  return directProviderConfigured();
}

export function isVtopScheduleProviderConfigured() {
  return directProviderConfigured();
}

export function isVtopGradesProviderConfigured() {
  return directProviderConfigured();
}

export function isVtopCalendarProviderConfigured() { return directProviderConfigured(); }
export function isVtopStaffProviderConfigured() { return directProviderConfigured(); }
