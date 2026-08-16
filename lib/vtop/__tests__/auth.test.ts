import { describe, expect, it } from "vitest";
import { disconnectVtop, getActiveVtopSession, loginToVtop } from "../core";
import type { VtopAuthClient, VtopSessionData, VtopSessionStore } from "../types";
import { VtopIntegrationError } from "../types";
import { withVtopSessionExpiryHandlingWithStore } from "../service";

class MemoryStore implements VtopSessionStore {
  records = new Map<string, VtopSessionData>();
  async save(userId: string, session: VtopSessionData) { this.records.set(userId, session); }
  async find(userId: string) { return this.records.get(userId) ?? null; }
  async delete(userId: string) { this.records.delete(userId); }
}

const credentials = { username: "test-student", password: "mock-password" };
const successResponse = { success: true, cookies: "mock-cookie", csrf: "mock-csrf", authorizedID: "22BCE0001", semesterId: "SM001" };
const clientWith = (response: unknown): VtopAuthClient => ({ login: async () => response });

async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toMatchObject({ name: "VtopIntegrationError", code });
}

describe("loginToVtop", () => {
  it("stores a successful session but returns no cookies or CSRF token", async () => {
    const store = new MemoryStore();
    const result = await loginToVtop("user-1", credentials, { client: clientWith(successResponse), store, now: () => new Date("2026-08-15T12:00:00Z"), ttlMinutes: 60 });
    expect(result).toEqual({ connected: true, authorizedId: "22BCE0001", semesterId: "SM001", expiresAt: new Date("2026-08-15T13:00:00Z") });
    expect(result).not.toHaveProperty("cookies");
    expect(result).not.toHaveProperty("csrf");
    expect(store.records.get("user-1")?.cookies).toBe("mock-cookie");
    expect(JSON.stringify([...store.records.entries()])).not.toContain(credentials.password);
  });

  it("handles invalid credentials", async () => {
    await expectCode(loginToVtop("user-1", credentials, { client: clientWith({ success: false }), store: new MemoryStore() }), "INVALID_CREDENTIALS");
  });

  it("rejects missing session data", async () => {
    await expectCode(loginToVtop("user-1", credentials, { client: clientWith({ ...successResponse, cookies: undefined }), store: new MemoryStore() }), "MISSING_SESSION");
  });

  it("rejects a missing authorized ID", async () => {
    await expectCode(loginToVtop("user-1", credentials, { client: clientWith({ ...successResponse, authorizedID: undefined }), store: new MemoryStore() }), "MISSING_AUTHORIZED_ID");
  });

  it("rejects a missing CSRF token", async () => {
    await expectCode(loginToVtop("user-1", credentials, { client: clientWith({ ...successResponse, csrf: undefined }), store: new MemoryStore() }), "MISSING_CSRF");
  });

  it("rejects an unexpected response shape", async () => {
    await expectCode(loginToVtop("user-1", credentials, { client: clientWith({ status: "ok" }), store: new MemoryStore() }), "UNEXPECTED_RESPONSE");
  });

  it("strictly rejects unreviewed authentication response fields", async () => {
    await expectCode(loginToVtop("user-1", credentials, { client: clientWith({ ...successResponse, rawSession: "must-not-be-accepted" }), store: new MemoryStore() }), "UNEXPECTED_RESPONSE");
  });

  it("surfaces network and timeout failures safely", async () => {
    const networkClient: VtopAuthClient = { login: async () => { throw new VtopIntegrationError("NETWORK_FAILURE"); } };
    const timeoutClient: VtopAuthClient = { login: async () => { throw new VtopIntegrationError("TIMEOUT"); } };
    await expectCode(loginToVtop("user-1", credentials, { client: networkClient, store: new MemoryStore() }), "NETWORK_FAILURE");
    await expectCode(loginToVtop("user-1", credentials, { client: timeoutClient, store: new MemoryStore() }), "TIMEOUT");
  });
});

describe("VTOP session ownership and expiry", () => {
  it("deletes and rejects an expired session", async () => {
    const store = new MemoryStore();
    await store.save("user-1", { cookies: "secret", csrf: "secret", authorizedId: "22BCE0001", createdAt: new Date("2026-08-15T10:00:00Z"), expiresAt: new Date("2026-08-15T11:00:00Z") });
    await expectCode(getActiveVtopSession("user-1", store, new Date("2026-08-15T12:00:00Z")), "SESSION_EXPIRED");
    expect(store.records.has("user-1")).toBe(false);
  });

  it("never returns another user's session", async () => {
    const store = new MemoryStore();
    await store.save("user-1", { cookies: "secret", csrf: "secret", authorizedId: "22BCE0001", createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000) });
    expect(await getActiveVtopSession("user-2", store)).toBeNull();
  });

  it("disconnects only the requested user's session", async () => {
    const store = new MemoryStore();
    const session = { cookies: "secret", csrf: "secret", authorizedId: "22BCE0001", createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000) };
    await store.save("user-1", session);
    await store.save("user-2", { ...session, authorizedId: "22BCE0002" });
    await disconnectVtop("user-1", store);
    expect(await store.find("user-1")).toBeNull();
    expect(await store.find("user-2")).not.toBeNull();
  });

  it("invalidates only the affected session when an authenticated request reports expiry", async () => {
    const store = new MemoryStore();
    const session = { cookies: "secret", csrf: "secret", authorizedId: "22BCE0001", createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000) };
    await store.save("user-1", session);
    await store.save("user-2", { ...session, authorizedId: "22BCE0002" });
    await expectCode(withVtopSessionExpiryHandlingWithStore("user-1", async () => { throw new VtopIntegrationError("INVALID_SESSION"); }, store), "SESSION_EXPIRED");
    expect(await store.find("user-1")).toBeNull();
    expect(await store.find("user-2")).not.toBeNull();
  });
});
