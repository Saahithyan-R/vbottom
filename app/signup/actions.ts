"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createSession } from "@/lib/auth/session";
import {
  createSignupAccount,
  isSignupConfigured,
  SignupAccountError,
  verifySignupInvite,
} from "@/lib/auth/signup";
import { checkRateLimit, clientAddress } from "@/lib/security/rate-limit";

export interface SignupState { error?: string }

const signupSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(200)
    .regex(/[a-z]/)
    .regex(/[A-Z]/)
    .regex(/[0-9]/),
  confirmPassword: z.string().min(1).max(200),
  inviteCode: z.string().trim().min(1).max(200),
  next: z.string().optional(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords do not match.",
  path: ["confirmPassword"],
});

export async function signupAction(_state: SignupState, formData: FormData): Promise<SignupState> {
  const parsed = signupSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
    inviteCode: formData.get("inviteCode"),
    next: formData.get("next"),
  });
  if (!parsed.success) {
    const passwordIssue = parsed.error.issues.some((issue) => issue.path[0] === "password");
    const confirmationIssue = parsed.error.issues.some((issue) => issue.path[0] === "confirmPassword");
    if (confirmationIssue) return { error: "Passwords do not match." };
    if (passwordIssue) return { error: "Use at least 12 characters with uppercase, lowercase, and a number." };
    return { error: "Enter your name, a valid email address, and the invitation code." };
  }

  const email = parsed.data.email.toLowerCase();
  try {
    const address = await clientAddress();
    const [accountLimit, addressLimit] = await Promise.all([
      checkRateLimit({ scope: "signup-account", identifier: email, limit: 4, windowMs: 60 * 60_000 }),
      checkRateLimit({ scope: "signup-address", identifier: address, limit: 12, windowMs: 60 * 60_000 }),
    ]);
    if (!accountLimit.allowed || !addressLimit.allowed) {
      return { error: "Too many registration attempts. Please wait and try again." };
    }
  } catch {
    return { error: "Registration is temporarily unavailable. Please try again." };
  }

  if (!isSignupConfigured()) return { error: "Registration is currently unavailable." };
  if (!verifySignupInvite(parsed.data.inviteCode)) return { error: "Invalid invitation code." };

  let user: { id: string };
  try {
    user = await createSignupAccount({
      name: parsed.data.name,
      email,
      password: parsed.data.password,
    });
  } catch (error) {
    if (error instanceof SignupAccountError) {
      if (error.code === "ACCOUNT_EXISTS") return { error: "An account with this email already exists." };
      return { error: "VBottom has reached its 10-account limit." };
    }
    return { error: "Your account could not be created. Please try again." };
  }

  try {
    await createSession(user.id);
  } catch {
    return { error: "Your account was created, but automatic sign-in failed. Sign in with your new password." };
  }

  const destination = parsed.data.next?.startsWith("/") && !parsed.data.next.startsWith("//") ? parsed.data.next : "/";
  redirect(destination);
}
