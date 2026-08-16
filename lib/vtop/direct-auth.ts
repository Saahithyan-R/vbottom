import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { decryptVtopSession, encryptVtopSession } from "./crypto";
import type {
  SafeVtopAuthChallenge,
  SafeVtopConnection,
  VtopAuthChallengeStore,
  VtopCredentials,
  VtopDirectAuthClient,
  VtopPendingAuthSecrets,
  VtopSessionStore,
} from "./types";
import { VtopIntegrationError } from "./types";

const pendingSchema = z.object({
  username: z.string().min(1).max(50),
  password: z.string().min(1).max(200),
  cookies: z.string().min(1).max(16_000),
  csrf: z.string().min(1).max(500),
}).strict();

function tokenHash(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function challengeTtlMs() {
  const configured = Number(process.env.VTOP_AUTH_CHALLENGE_TTL_SECONDS ?? 300);
  const seconds = Number.isFinite(configured) ? Math.min(Math.max(configured, 60), 600) : 300;
  return seconds * 1_000;
}

function sessionTtlMs() {
  const configured = Number(process.env.VTOP_SESSION_TTL_MINUTES ?? 60);
  const minutes = Number.isFinite(configured) ? Math.min(Math.max(configured, 5), 24 * 60) : 60;
  return minutes * 60_000;
}

export async function beginDirectVtopLogin(
  userId: string,
  credentials: VtopCredentials,
  dependencies: { client: VtopDirectAuthClient; challenges: VtopAuthChallengeStore; now?: () => Date },
): Promise<SafeVtopAuthChallenge> {
  const username = credentials.username.trim().toUpperCase();
  if (!username || !credentials.password) throw new VtopIntegrationError("INVALID_CREDENTIALS");
  const started = await dependencies.client.beginLogin({ username, password: credentials.password });
  const secrets = pendingSchema.parse(started.secrets);
  const challengeToken = randomBytes(32).toString("base64url");
  const now = dependencies.now?.() ?? new Date();
  const expiresAt = new Date(now.getTime() + challengeTtlMs());
  await dependencies.challenges.save(
    userId,
    tokenHash(challengeToken),
    encryptVtopSession(userId, JSON.stringify(secrets)),
    expiresAt,
  );
  return { challengeToken, captchaImage: started.captchaImage, expiresAt };
}

export async function completeDirectVtopLogin(
  userId: string,
  input: { challengeToken: string; captchaAnswer: string },
  dependencies: { client: VtopDirectAuthClient; challenges: VtopAuthChallengeStore; sessions: VtopSessionStore; now?: () => Date },
): Promise<SafeVtopConnection> {
  if (!/^[A-Za-z0-9_-]{40,100}$/.test(input.challengeToken) || !/^[A-Za-z0-9]{1,12}$/.test(input.captchaAnswer.trim())) {
    throw new VtopIntegrationError("INVALID_CAPTCHA");
  }
  const now = dependencies.now?.() ?? new Date();
  const encrypted = await dependencies.challenges.consume(userId, tokenHash(input.challengeToken), now);
  if (!encrypted) throw new VtopIntegrationError("CAPTCHA_EXPIRED");
  let secrets: VtopPendingAuthSecrets;
  try {
    secrets = pendingSchema.parse(JSON.parse(decryptVtopSession(userId, encrypted)));
  } catch (error) {
    if (error instanceof VtopIntegrationError && error.code === "NOT_CONFIGURED") throw error;
    throw new VtopIntegrationError("CAPTCHA_EXPIRED");
  }
  const authenticated = await dependencies.client.completeLogin(secrets, input.captchaAnswer.trim().toUpperCase());
  const expiresAt = new Date(now.getTime() + sessionTtlMs());
  await dependencies.sessions.save(userId, {
    cookies: authenticated.cookies,
    csrf: authenticated.csrf,
    authorizedId: authenticated.authorizedId,
    semesterId: authenticated.semesterId,
    createdAt: now,
    expiresAt,
  });
  return { connected: true, authorizedId: authenticated.authorizedId, semesterId: authenticated.semesterId, expiresAt };
}
