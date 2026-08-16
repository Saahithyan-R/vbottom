"use client";

import { useActionState } from "react";
import { RefreshCw } from "lucide-react";
import {
  syncCalendarAction,
  syncStaffAction,
  type FoundationSyncState,
} from "@/app/actions/foundation";

const actions = { calendar: syncCalendarAction, staff: syncStaffAction };
const labels = { calendar: "Update calendar", staff: "Update staff" };

export function IntegrationSyncButton({
  operation,
  disabled = false,
}: {
  operation: keyof typeof actions;
  disabled?: boolean;
}) {
  const [state, action, pending] = useActionState<FoundationSyncState, FormData>(
    actions[operation],
    {},
  );

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <form action={action}>
        <button
          disabled={disabled || pending}
          className="flex min-h-11 items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw size={16} className={pending ? "animate-spin" : ""} />
          {pending ? "Updating…" : labels[operation]}
        </button>
      </form>
      {state.message && (
        <p
          role="status"
          className={
            state.success
              ? "max-w-sm text-xs text-emerald-700"
              : "max-w-sm text-xs text-red-600"
          }
        >
          {state.message}
        </p>
      )}
    </div>
  );
}
