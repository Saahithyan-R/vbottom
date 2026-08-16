import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({
  user: {
    count: vi.fn(),
    create: vi.fn(),
  },
}));
const transaction = vi.hoisted(() => vi.fn());
const passwordHash = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: transaction } }));
vi.mock("@/lib/auth/password", () => ({ hashPassword: passwordHash }));

import {
  createSignupAccount,
  isSignupConfigured,
  SignupAccountError,
  verifySignupInvite,
} from "../signup";

describe("private account signup", () => {
  const originalInvite = process.env.SIGNUP_INVITE_CODE;

  beforeEach(() => {
    process.env.SIGNUP_INVITE_CODE = "a-private-test-invite-code";
    database.user.count.mockReset();
    database.user.create.mockReset();
    transaction.mockReset();
    passwordHash.mockReset();
    transaction.mockImplementation((callback) => callback(database));
    passwordHash.mockResolvedValue("hashed-password");
  });

  afterEach(() => {
    if (originalInvite === undefined) delete process.env.SIGNUP_INVITE_CODE;
    else process.env.SIGNUP_INVITE_CODE = originalInvite;
  });

  it("rejects missing, placeholder, and incorrect invitation codes", () => {
    expect(isSignupConfigured()).toBe(true);
    expect(verifySignupInvite("wrong-code")).toBe(false);
    expect(verifySignupInvite("a-private-test-invite-code")).toBe(true);

    process.env.SIGNUP_INVITE_CODE = "replace-with-a-private-code";
    expect(isSignupConfigured()).toBe(false);
    expect(verifySignupInvite("replace-with-a-private-code")).toBe(false);
  });

  it("hashes the password and creates an account below the limit", async () => {
    database.user.count.mockResolvedValue(9);
    database.user.create.mockResolvedValue({ id: "user-10" });

    await expect(createSignupAccount({ name: "Student", email: "student@example.com", password: "StrongPassword1" })).resolves.toEqual({ id: "user-10" });
    expect(passwordHash).toHaveBeenCalledWith("StrongPassword1");
    expect(database.user.create).toHaveBeenCalledWith({
      data: { name: "Student", email: "student@example.com", passwordHash: "hashed-password" },
      select: { id: true },
    });
  });

  it("enforces the ten-account limit", async () => {
    database.user.count.mockResolvedValue(10);
    await expect(createSignupAccount({ name: "Student", email: "student@example.com", password: "StrongPassword1" }))
      .rejects.toEqual(expect.objectContaining<Partial<SignupAccountError>>({ code: "ACCOUNT_LIMIT_REACHED" }));
    expect(database.user.create).not.toHaveBeenCalled();
  });
});
