"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSession, deleteCurrentSession } from "@/lib/auth/session";
import { verifyPassword } from "@/lib/auth/password";
import { checkRateLimit, clientAddress } from "@/lib/security/rate-limit";

export interface LoginState { error?: string }

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(200),
  next: z.string().optional(),
});

const DUMMY_HASH = "$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxvO3wE0aGmN5lWbX0QYq5nU7eK";

export async function loginAction(_state: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Enter a valid email address and password." };
  const email = parsed.data.email.toLowerCase();
  try {
    const address = await clientAddress();
    const [accountLimit, addressLimit] = await Promise.all([
      checkRateLimit({ scope: "login-account", identifier: email, limit: 6, windowMs: 15 * 60_000 }),
      checkRateLimit({ scope: "login-address", identifier: address, limit: 30, windowMs: 15 * 60_000 }),
    ]);
    if (!accountLimit.allowed || !addressLimit.allowed) {
      return { error: "Too many sign-in attempts. Please wait and try again." };
    }
  } catch {
    return { error: "Sign-in is temporarily unavailable. Please try again." };
  }
  let user: { id: string; passwordHash: string } | null;
  try {
    user = await prisma.user.findUnique({ where: { email }, select: { id: true, passwordHash: true } });
  } catch {
    return { error: "Sign-in is temporarily unavailable. Please try again." };
  }
  const valid = await verifyPassword(parsed.data.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !valid) return { error: "Invalid email address or password." };
  try {
    await createSession(user.id);
  } catch {
    return { error: "A secure session could not be created. Please try again." };
  }
  const destination = parsed.data.next?.startsWith("/") && !parsed.data.next.startsWith("//") ? parsed.data.next : "/";
  redirect(destination);
}

export async function logoutAction() {
  await deleteCurrentSession();
  redirect("/login");
}
