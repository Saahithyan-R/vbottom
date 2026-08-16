import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { decryptVtopSession, encryptVtopSession } from "../crypto";

describe("VTOP session encryption", () => {
  const originalKey = process.env.VTOP_SESSION_ENCRYPTION_KEY;
  beforeEach(() => { process.env.VTOP_SESSION_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64"); });
  afterEach(() => {
    if (originalKey === undefined) delete process.env.VTOP_SESSION_ENCRYPTION_KEY;
    else process.env.VTOP_SESSION_ENCRYPTION_KEY = originalKey;
  });

  it("encrypts sensitive session values at rest", () => {
    const plaintext = JSON.stringify({ cookies: "mock-session-cookie", csrf: "mock-csrf-token" });
    const encrypted = encryptVtopSession("user-1", plaintext);
    expect(encrypted).not.toContain("mock-session-cookie");
    expect(encrypted).not.toContain("mock-csrf-token");
    expect(decryptVtopSession("user-1", encrypted)).toBe(plaintext);
  });

  it("binds ciphertext to its owning VBottom user", () => {
    const encrypted = encryptVtopSession("user-1", "secret");
    expect(() => decryptVtopSession("user-2", encrypted)).toThrowError(expect.objectContaining({ code: "INVALID_SESSION" }));
  });
});
