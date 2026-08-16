"use server";

import { revalidatePath, updateTag } from "next/cache";
import { CACHE_TAGS, ownerCacheTag } from "@/lib/server-cache";
import { enforceUserRateLimit } from "@/lib/security/rate-limit";
import { requireUser } from "@/lib/auth/session";
import { VtopIntegrationError, type VtopErrorCode } from "@/lib/vtop/types";
import { syncGrades } from "@/services/grades-service";

export interface GradesSyncState { success?: boolean; message?: string; syncedAt?: string }

const safeMessages: Partial<Record<VtopErrorCode, string>> = {
  CONNECTION_REQUIRED: "Connect VTOP in Settings before syncing grades.",
  SESSION_EXPIRED: "Your VTOP session has expired. Please reconnect VTOP.",
  INVALID_SESSION: "Your saved VTOP session is invalid. Reconnect it in Settings.",
  NOT_CONFIGURED: "Grade updates are not available right now.",
  UNAVAILABLE: "VTOP grades are currently unavailable.",
  NETWORK_FAILURE: "VTOP could not be reached.",
  TIMEOUT: "The grades request timed out. Please try again.",
  UNEXPECTED_RESPONSE: "VTOP returned grades in an unexpected format.",
  AUTHENTICATION_FAILED: "VTOP could not verify this grade request.",
  SEMESTER_UNAVAILABLE: "VTOP did not expose a current semester for grades.",
};

export async function syncGradesAction(): Promise<GradesSyncState> {
  const user = await requireUser();
  try {
    const limit = await enforceUserRateLimit(user.id, "vtop-sync-grades");
    if (!limit.allowed) return { success: false, message: "Please wait before syncing grades again." };
    const result = await syncGrades(user.id);
    const courseCount = result.semesters.reduce((total, semester) => total + semester.grades.length, 0);
    const syncedAt = new Date().toISOString();
    updateTag(ownerCacheTag(CACHE_TAGS.academic, user.id));
    revalidatePath("/grades");
    revalidatePath("/gpa-cgpa");
    revalidatePath("/");
    return { success: true, message: courseCount ? `Synced ${courseCount} course grade${courseCount === 1 ? "" : "s"}.` : "VTOP returned no grade records.", syncedAt };
  } catch (error) {
    if (error instanceof VtopIntegrationError) return { success: false, message: safeMessages[error.code] ?? "Grade synchronization failed safely." };
    return { success: false, message: "Your academic results could not be saved. Please try again." };
  }
}
