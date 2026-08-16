import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const queryRaw = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: queryRaw } }));

import { checkRateLimit } from "../rate-limit";

describe("database-backed rate limiting", () => {
  const original = process.env.AUTH_SECRET;
  beforeEach(() => {
    process.env.AUTH_SECRET = "phase-eight-test-secret-that-is-long-enough";
    queryRaw.mockReset();
  });
  afterEach(() => {
    if (original === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = original;
  });

  it("allows requests within the window without storing the raw identifier", async () => {
    queryRaw.mockResolvedValue([{ count: 2, expiresAt: new Date(Date.now() + 60_000) }]);
    const result = await checkRateLimit({ scope: "login-account", identifier: "student@example.com", limit: 6, windowMs: 60_000 });
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(4);
    expect(JSON.stringify(queryRaw.mock.calls)).not.toContain("student@example.com");
  });

  it("blocks requests beyond the configured limit", async () => {
    queryRaw.mockResolvedValue([{ count: 7, expiresAt: new Date(Date.now() + 60_000) }]);
    await expect(checkRateLimit({ scope: "login-account", identifier: "student@example.com", limit: 6, windowMs: 60_000 })).resolves.toMatchObject({ allowed: false, remaining: 0 });
  });
});
