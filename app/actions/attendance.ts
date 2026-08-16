"use server";

import { revalidatePath, updateTag } from "next/cache";
import { CACHE_TAGS, ownerCacheTag } from "@/lib/server-cache";
import { enforceUserRateLimit } from "@/lib/security/rate-limit";
import { requireUser } from "@/lib/auth/session";
import { VtopIntegrationError, type VtopErrorCode } from "@/lib/vtop/types";
import { syncAttendance } from "@/services/attendance-service";

export interface AttendanceSyncState { success?: boolean; message?: string; syncedAt?: string }

const safeMessages: Partial<Record<VtopErrorCode, string>> = {
  CONNECTION_REQUIRED: "Connect VTOP in Settings before syncing attendance.",
  SESSION_EXPIRED: "Your VTOP session has expired. Please reconnect VTOP.",
  INVALID_SESSION: "Your saved VTOP session is invalid. Reconnect it in Settings.",
  NOT_CONFIGURED: "Attendance updates are not available right now.",
  UNAVAILABLE: "VTOP attendance is currently unavailable.",
  NETWORK_FAILURE: "VTOP could not be reached.",
  TIMEOUT: "The attendance request timed out. Please try again.",
  UNEXPECTED_RESPONSE: "VTOP returned attendance in an unexpected format.",
  AUTHENTICATION_FAILED: "VTOP could not verify this attendance request.",
  SEMESTER_UNAVAILABLE: "VTOP did not expose a current semester for attendance.",
};

export async function syncAttendanceAction(): Promise<AttendanceSyncState> {
  const user = await requireUser();
  try {
    const limit = await enforceUserRateLimit(user.id, "vtop-sync-attendance");
    if (!limit.allowed) return { success: false, message: "Please wait before syncing attendance again." };
    const result = await syncAttendance(user.id);
    const syncedAt = new Date().toISOString();
    updateTag(ownerCacheTag(CACHE_TAGS.academic, user.id));
    revalidatePath("/attendance");
    revalidatePath("/");
    return { success: true, message: result.courses.length ? `Synced ${result.courses.length} course${result.courses.length === 1 ? "" : "s"}.` : "VTOP returned no attendance records for this semester.", syncedAt };
  } catch (error) {
    if (error instanceof VtopIntegrationError) return { success: false, message: safeMessages[error.code] ?? "Attendance synchronization failed safely." };
    return { success: false, message: "Attendance could not be saved. Please try again." };
  }
}
