import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "./password";

export const MAX_VBOTTOM_USERS = 10;

export type SignupAccountErrorCode = "ACCOUNT_EXISTS" | "ACCOUNT_LIMIT_REACHED";

export class SignupAccountError extends Error {
  constructor(public readonly code: SignupAccountErrorCode) {
    super(code);
    this.name = "SignupAccountError";
  }
}

function configuredInviteCode() {
  const code = process.env.SIGNUP_INVITE_CODE?.trim();
  if (!code || code.length < 16 || code.toLowerCase().includes("replace-with")) return null;
  return code;
}

function digest(value: string) {
  return createHash("sha256").update(value, "utf8").digest();
}

export function isSignupConfigured() {
  return configuredInviteCode() !== null;
}

export function verifySignupInvite(candidate: string) {
  const expected = configuredInviteCode();
  if (!expected) return false;
  return timingSafeEqual(digest(candidate.trim()), digest(expected));
}

export async function createSignupAccount(input: { name: string; email: string; password: string }) {
  const passwordHash = await hashPassword(input.password);

  try {
    return await prisma.$transaction(async (database) => {
      const userCount = await database.user.count();
      if (userCount >= MAX_VBOTTOM_USERS) throw new SignupAccountError("ACCOUNT_LIMIT_REACHED");

      return database.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash,
        },
        select: { id: true },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof SignupAccountError) throw error;
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new SignupAccountError("ACCOUNT_EXISTS");
    }
    throw error;
  }
}
