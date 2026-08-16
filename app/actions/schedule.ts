"use server";

import { revalidatePath, updateTag } from "next/cache";
import { CACHE_TAGS, ownerCacheTag } from "@/lib/server-cache";
import { enforceUserRateLimit } from "@/lib/security/rate-limit";
import { requireUser } from "@/lib/auth/session";
import { VtopIntegrationError, type VtopErrorCode } from "@/lib/vtop/types";
import { syncSchedule } from "@/services/schedule-service";

export interface ScheduleSyncState { success?: boolean; message?: string; syncedAt?: string }

const safeMessages: Partial<Record<VtopErrorCode, string>> = {
  CONNECTION_REQUIRED: "Connect VTOP in Settings before syncing your schedule.",
  SESSION_EXPIRED: "Your VTOP session has expired. Please reconnect VTOP.",
  INVALID_SESSION: "Your saved VTOP session is invalid. Reconnect it in Settings.",
  NOT_CONFIGURED: "Schedule updates are not available right now.",
  UNAVAILABLE: "Your VTOP schedule is currently unavailable.",
  NETWORK_FAILURE: "VTOP could not be reached.",
  TIMEOUT: "The schedule request timed out. Please try again.",
  UNEXPECTED_RESPONSE: "VTOP returned your schedule in an unexpected format.",
  AUTHENTICATION_FAILED: "VTOP could not verify this schedule request.",
  SEMESTER_UNAVAILABLE: "VTOP did not expose a current semester for the timetable.",
  UNSUPPORTED_OPERATION: "VTOP timetable synchronization is unavailable for this semester.",
};

export async function syncScheduleAction(): Promise<ScheduleSyncState> {
  const user = await requireUser();
  try {
    const limit = await enforceUserRateLimit(user.id, "vtop-sync-schedule");
    if (!limit.allowed) return { success: false, message: "Please wait before syncing your schedule again." };
    const result = await syncSchedule(user.id);
    const syncedAt = new Date().toISOString();
    updateTag(ownerCacheTag(CACHE_TAGS.academic, user.id));
    updateTag(ownerCacheTag(CACHE_TAGS.calendar, user.id));
    revalidatePath("/schedule");
    revalidatePath("/calendar");
    revalidatePath("/attendance/planner");
    revalidatePath("/");
    return { success: true, message: `Synced ${result.entries.length} class${result.entries.length === 1 ? "" : "es"}.`, syncedAt };
  } catch (error) {
    if (error instanceof VtopIntegrationError) return { success: false, message: safeMessages[error.code] ?? "Schedule synchronization failed safely." };
    return { success: false, message: "Your schedule could not be saved. Please try again." };
  }
}
