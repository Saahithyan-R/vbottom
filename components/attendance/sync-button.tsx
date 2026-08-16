"use client";

import { useActionState } from "react";
import { RefreshCw } from "lucide-react";
import { syncAttendanceAction, type AttendanceSyncState } from "@/app/actions/attendance";

export function AttendanceSyncButton({ disabled = false }: { disabled?: boolean }) {
  const [state, action, pending] = useActionState<AttendanceSyncState, FormData>(syncAttendanceAction, {});
  return <div className="flex flex-col items-start gap-2 sm:items-end"><form action={action}><button disabled={disabled || pending} className="flex items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-50"><RefreshCw size={16} className={pending ? "animate-spin" : ""} />{pending ? "Syncing…" : "Sync Attendance"}</button></form>{state.message && <p role="status" className={state.success ? "max-w-sm text-xs text-emerald-700" : "max-w-sm text-xs text-red-600"}>{state.message}</p>}</div>;
}
