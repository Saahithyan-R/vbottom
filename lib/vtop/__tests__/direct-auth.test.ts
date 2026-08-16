import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { beginDirectVtopLogin, completeDirectVtopLogin } from "../direct-auth";
import type { VtopAuthChallengeStore, VtopDirectAuthClient, VtopPendingAuthSecrets, VtopSessionData, VtopSessionStore } from "../types";

class MemoryChallenges implements VtopAuthChallengeStore {
  records = new Map<string, { userId: string; encrypted: string; expiresAt: Date }>();
  async save(userId: string, tokenHash: string, encryptedPayload: string, expiresAt: Date) {
    for (const [key, record] of this.records) if (record.userId === userId) this.records.delete(key);
    this.records.set(tokenHash, { userId, encrypted: encryptedPayload, expiresAt });
  }
  async consume(userId: string, tokenHash: string, now: Date) {
    const record = this.records.get(tokenHash);
    if (!record || record.userId !== userId) return null;
    this.records.delete(tokenHash);
    return record.expiresAt > now ? record.encrypted : null;
  }
  async deleteForUser(userId: string) {
    for (const [key, record] of this.records) if (record.userId === userId) this.records.delete(key);
  }
}

class MemorySessions implements VtopSessionStore {
  records = new Map<string, VtopSessionData>();
  async save(userId: string, session: VtopSessionData) { this.records.set(userId, session); }
  async find(userId: string) { return this.records.get(userId) ?? null; }
  async delete(userId: string) { this.records.delete(userId); }
}

const credentials = { username: "25bce1225", password: "ephemeral-password" };
const pending: VtopPendingAuthSecrets = { username: "25BCE1225", password: credentials.password, cookies: "cookiesession1=safe", csrf: "login-csrf" };
const client: VtopDirectAuthClient = {
  beginLogin: async () => ({ captchaImage: "data:image/jpeg;base64,U0FGRQ==", secrets: pending }),
  completeLogin: async (_secrets, answer) => answer === "ABC123"
    ? { cookies: "JSESSIONID=safe", csrf: "post-login-csrf", authorizedId: "25BCE1225", semesterId: "CH20262701" }
    : Promise.reject(Object.assign(new Error("INVALID_CAPTCHA"), { code: "INVALID_CAPTCHA" })),
  verifySession: async () => ({ csrf: "post-login-csrf" }),
  resolveSemester: async () => "CH20262701",
};

describe("owner-scoped, single-use VTOP authentication challenges", () => {
  beforeEach(() => {
    process.env.VTOP_SESSION_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    process.env.VTOP_AUTH_CHALLENGE_TTL_SECONDS = "300";
  });
  afterEach(() => {
    delete process.env.VTOP_SESSION_ENCRYPTION_KEY;
    delete process.env.VTOP_AUTH_CHALLENGE_TTL_SECONDS;
  });

  it("stores credentials only inside an owner-bound encrypted short-lived payload", async () => {
    const challenges = new MemoryChallenges();
    const result = await beginDirectVtopLogin("user-1", credentials, { client, challenges, now: () => new Date("2026-08-16T10:00:00Z") });
    const stored = [...challenges.records.values()][0];
    expect(result).toMatchObject({ captchaImage: "data:image/jpeg;base64,U0FGRQ==", expiresAt: new Date("2026-08-16T10:05:00Z") });
    expect(JSON.stringify(result)).not.toContain(credentials.password);
    expect(stored.encrypted).not.toContain(credentials.password);
    expect(stored.encrypted).not.toContain("cookiesession1");
  });

  it("consumes the challenge once, saves the session for its owner, and never persists the CAPTCHA answer", async () => {
    const challenges = new MemoryChallenges();
    const sessions = new MemorySessions();
    const challenge = await beginDirectVtopLogin("user-1", credentials, { client, challenges });
    const result = await completeDirectVtopLogin("user-1", { challengeToken: challenge.challengeToken, captchaAnswer: "ABC123" }, { client, challenges, sessions });
    expect(result).toMatchObject({ connected: true, authorizedId: "25BCE1225", semesterId: "CH20262701" });
    expect(challenges.records.size).toBe(0);
    expect(JSON.stringify([...sessions.records])).not.toContain("ABC123");
    await expect(completeDirectVtopLogin("user-1", { challengeToken: challenge.challengeToken, captchaAnswer: "ABC123" }, { client, challenges, sessions })).rejects.toMatchObject({ code: "CAPTCHA_EXPIRED" });
  });

  it("prevents cross-user challenge access", async () => {
    const challenges = new MemoryChallenges();
    const sessions = new MemorySessions();
    const challenge = await beginDirectVtopLogin("user-1", credentials, { client, challenges });
    await expect(completeDirectVtopLogin("user-2", { challengeToken: challenge.challengeToken, captchaAnswer: "ABC123" }, { client, challenges, sessions })).rejects.toMatchObject({ code: "CAPTCHA_EXPIRED" });
    expect(sessions.records.has("user-2")).toBe(false);
    expect(challenges.records.size).toBe(1);
  });

  it("deletes and rejects an expired challenge", async () => {
    const challenges = new MemoryChallenges();
    const sessions = new MemorySessions();
    const challenge = await beginDirectVtopLogin("user-1", credentials, { client, challenges, now: () => new Date("2026-08-16T10:00:00Z") });
    await expect(completeDirectVtopLogin("user-1", { challengeToken: challenge.challengeToken, captchaAnswer: "ABC123" }, { client, challenges, sessions, now: () => new Date("2026-08-16T10:06:00Z") })).rejects.toMatchObject({ code: "CAPTCHA_EXPIRED" });
    expect(challenges.records.size).toBe(0);
  });
});
