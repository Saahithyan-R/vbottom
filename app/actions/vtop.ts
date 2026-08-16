"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { disconnectVtopForUser } from "@/lib/vtop/service";
import { VtopIntegrationError, type VtopErrorCode } from "@/lib/vtop/types";
import { beginVtopChallenge, completeVtopChallenge, verifyVtopConnection } from "@/services/vtop-connection-service";
import { CACHE_TAGS, ownerCacheTag } from "@/lib/server-cache";
import { enforceUserRateLimit } from "@/lib/security/rate-limit";

export interface VtopActionState {
  success?: boolean;
  message?: string;
  authorizedId?: string;
  attendanceCourses?: number;
  challengeToken?: string;
  captchaImage?: string;
  challengeExpiresAt?: string;
}

const credentialsSchema = z.object({
  vtopUsername: z.string().trim().min(1).max(50),
  vtopPassword: z.string().min(1).max(200),
});

const captchaSchema = z.object({
  challengeToken: z.string().min(40).max(100),
  captchaAnswer: z.string().trim().min(1).max(12),
});

const safeMessages: Record<VtopErrorCode, string> = {
  INVALID_CREDENTIALS: "VTOP rejected those credentials.",
  CAPTCHA_REQUIRED: "Enter the CAPTCHA shown to continue.",
  INVALID_CAPTCHA: "VTOP rejected that CAPTCHA. Start a new connection attempt.",
  CAPTCHA_EXPIRED: "That CAPTCHA challenge expired or was already used. Start again.",
  CAPTCHA_UNSUPPORTED: "VTOP is currently using a CAPTCHA mode that VBottom cannot present safely.",
  AUTHENTICATION_FAILED: "VTOP authentication could not be completed.",
  UNAVAILABLE: "VTOP is currently unavailable.",
  NETWORK_FAILURE: "VTOP could not be reached.",
  TIMEOUT: "VTOP timed out. Please try again.",
  MISSING_SESSION: "VTOP did not establish a valid session.",
  MISSING_AUTHORIZED_ID: "VTOP did not return an authorized student ID.",
  MISSING_CSRF: "VTOP could not complete the secure sign-in request.",
  SESSION_EXPIRED: "The VTOP session has expired. Connect again.",
  INVALID_SESSION: "The saved VTOP session is invalid. Connect again.",
  UNEXPECTED_RESPONSE: "VTOP returned an unexpected page. Its structure may have changed.",
  CONNECTION_REQUIRED: "Connect your VTOP account before continuing.",
  SEMESTER_UNAVAILABLE: "VTOP did not identify a current semester for this session.",
  UNSUPPORTED_OPERATION: "This information is not available from VTOP right now.",
  NOT_CONFIGURED: "VTOP sign-in is not available right now.",
};

function safeFailure(error: unknown): VtopActionState {
  const code = error instanceof VtopIntegrationError ? error.code : "AUTHENTICATION_FAILED";
  return { success: false, message: safeMessages[code] };
}

export async function connectVtopAction(_state: VtopActionState, formData: FormData): Promise<VtopActionState> {
  const user = await requireUser();
  const parsed = credentialsSchema.safeParse({
    vtopUsername: formData.get("vtopUsername"),
    vtopPassword: formData.get("vtopPassword"),
  });
  if (!parsed.success) return { success: false, message: "Enter your VTOP Login ID and password." };
  try {
    const limit = await enforceUserRateLimit(user.id, "vtop-connect", 5, 15 * 60_000);
    if (!limit.allowed) return { success: false, message: "Too many VTOP connection attempts. Please wait and try again." };
    const challenge = await beginVtopChallenge(user.id, parsed.data.vtopUsername, parsed.data.vtopPassword);
    return {
      success: false,
      message: "Enter the CAPTCHA shown below. This challenge can be used once.",
      challengeToken: challenge.challengeToken,
      captchaImage: challenge.captchaImage,
      challengeExpiresAt: challenge.expiresAt.toISOString(),
    };
  } catch (error) {
    return safeFailure(error);
  }
}

export async function completeVtopAction(_state: VtopActionState, formData: FormData): Promise<VtopActionState> {
  const user = await requireUser();
  const parsed = captchaSchema.safeParse({
    challengeToken: formData.get("challengeToken"),
    captchaAnswer: formData.get("captchaAnswer"),
  });
  if (!parsed.success) return { success: false, message: "Enter the CAPTCHA shown above." };
  try {
    const limit = await enforceUserRateLimit(user.id, "vtop-captcha", 10, 10 * 60_000);
    if (!limit.allowed) return { success: false, message: "Too many CAPTCHA attempts. Start a new connection attempt later." };
    const result = await completeVtopChallenge(user.id, parsed.data.challengeToken, parsed.data.captchaAnswer);
    updateTag(ownerCacheTag(CACHE_TAGS.academic, user.id));
    revalidatePath("/settings");
    revalidatePath("/attendance");
    revalidatePath("/");
    const message = result.attendanceCourses !== undefined
      ? `VTOP connected and attendance synchronized (${result.attendanceCourses} courses).`
      : result.attendanceSyncFailed
        ? "VTOP connected, but the first attendance sync could not be completed. You can retry from Attendance."
        : "VTOP connected. VTOP did not expose a current semester, so attendance was not requested.";
    return { success: true, message, authorizedId: result.authorizedId, attendanceCourses: result.attendanceCourses };
  } catch (error) {
    return safeFailure(error);
  }
}

export async function verifyVtopAction(_state: VtopActionState, _formData: FormData): Promise<VtopActionState> {
  void _state;
  void _formData;
  const user = await requireUser();
  try {
    const limit = await enforceUserRateLimit(user.id, "vtop-verify", 10, 60_000);
    if (!limit.allowed) return { success: false, message: "Please wait before checking the VTOP connection again." };
    const result = await verifyVtopConnection(user.id);
    revalidatePath("/settings");
    if (result.status === "CONNECTED") return { success: true, message: "VTOP session is active.", authorizedId: result.authorizedId };
    if (result.status === "SESSION_EXPIRED") return { success: false, message: "Your VTOP session has expired. Please reconnect VTOP." };
    if (result.status === "DISCONNECTED") return { success: false, message: "Connect your VTOP account before continuing." };
    if (result.status === "VTOP_UNAVAILABLE") return { success: false, message: "VTOP is currently unavailable." };
    return { success: false, message: "VTOP returned an unexpected page. Its structure may have changed." };
  } catch (error) {
    return safeFailure(error);
  }
}

export async function disconnectVtopAction() {
  const user = await requireUser();
  await disconnectVtopForUser(user.id);
  revalidatePath("/settings");
}
