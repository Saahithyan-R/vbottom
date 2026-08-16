"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { CheckCircle2, Link2, LoaderCircle, LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import {
  connectVtopAction,
  completeVtopAction,
  disconnectVtopAction,
  verifyVtopAction,
  type VtopActionState,
} from "@/app/actions/vtop";

interface ConnectionStatus {
  authorizedId: string;
  semesterId?: string;
  expiresAt: string;
}

export function VtopIntegrationCard({ connection }: { connection: ConnectionStatus | null }) {
  const [state, action, pending] = useActionState<VtopActionState, FormData>(connectVtopAction, {});
  const [completion, completeAction, authenticating] = useActionState<VtopActionState, FormData>(completeVtopAction, {});
  const [verification, verifyAction, verifying] = useActionState<VtopActionState, FormData>(verifyVtopAction, {});
  const formRef = useRef<HTMLFormElement>(null);
  const [challengeDismissed, setChallengeDismissed] = useState(false);

  useEffect(() => {
    if (state.challengeToken || completion.success) formRef.current?.reset();
  }, [state.challengeToken, completion.success]);

  const connected = connection ?? (completion.success && completion.authorizedId
    ? { authorizedId: completion.authorizedId, expiresAt: "" }
    : null);

  return (
    <section id="academic-integration" className="panel p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Link2 size={18} className="text-forest" />
            <h2 className="text-lg font-bold">VTOP connection</h2>
          </div>
          <p className="mt-1 text-sm text-black/45">Connect VTOP without linking it to your VBottom password.</p>
        </div>
        {connected && (
          <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
            <CheckCircle2 size={14} />Connected
          </span>
        )}
      </div>

      {connected ? (
        <div className="mt-6 rounded-2xl border border-emerald-100 bg-emerald-50/50 p-5">
          <p className="text-sm font-semibold text-emerald-800">VTOP connected</p>
          <p className="mt-1 text-sm text-emerald-800/65">Student ID: {connected.authorizedId}</p>
          {connection?.semesterId && <p className="mt-1 text-xs text-emerald-800/55">Semester: {connection.semesterId}</p>}
          {verification.message && (
            <p role="status" className={verification.success ? "mt-3 text-sm text-emerald-700" : "mt-3 text-sm text-red-600"}>
              {verification.message}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <form action={verifyAction}>
              <button disabled={verifying} className="flex min-h-11 items-center gap-2 rounded-xl border border-emerald-700/20 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-800 disabled:opacity-60">
                {verifying ? <LoaderCircle size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                {verifying ? "Verifying…" : "Verify connection"}
              </button>
            </form>
            <form action={disconnectVtopAction}>
              <button className="flex min-h-11 items-center gap-2 rounded-xl border border-emerald-700/20 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-800">
                <LogOut size={15} />Disconnect VTOP
              </button>
            </form>
          </div>
        </div>
      ) : state.challengeToken && state.captchaImage && !challengeDismissed ? (
        <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50/60 p-5">
          <p className="text-sm font-semibold text-amber-900">CAPTCHA required</p>
          <p className="mt-1 text-xs leading-relaxed text-amber-900/65">Enter the characters shown below to continue signing in.</p>
          <div className="mt-4 overflow-hidden rounded-xl border border-amber-200 bg-white p-3">
            <Image src={state.captchaImage} alt="VTOP CAPTCHA" width={400} height={80} unoptimized className="h-auto w-full max-w-md" />
          </div>
          <form action={completeAction} className="mt-4 space-y-3">
            <input type="hidden" name="challengeToken" value={state.challengeToken} />
            <label className="block text-sm font-medium">Enter CAPTCHA
              <input name="captchaAnswer" required maxLength={12} autoComplete="one-time-code" spellCheck={false} className="mt-2 w-full max-w-xs rounded-xl border border-black/10 bg-white px-3 py-2.5 uppercase outline-none focus:border-forest/50" />
            </label>
            {completion.message && <p role="status" className={completion.success ? "text-sm text-emerald-700" : "text-sm text-red-600"}>{completion.message}</p>}
            <div className="flex flex-wrap gap-2">
              <button disabled={authenticating} className="flex min-h-11 items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
                {authenticating ? <LoaderCircle size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
                {authenticating ? "Authenticating…" : "Continue"}
              </button>
              <button type="button" onClick={() => setChallengeDismissed(true)} className="min-h-11 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-semibold text-black/60">Start over</button>
            </div>
          </form>
        </div>
      ) : (
        <form ref={formRef} action={action} onSubmit={() => setChallengeDismissed(false)} className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">VTOP Login ID
              <input name="vtopUsername" required maxLength={50} autoComplete="username" className="mt-2 w-full rounded-xl border border-black/10 bg-[#fafaf7] px-3 py-2.5 outline-none focus:border-forest/50" />
            </label>
            <label className="text-sm font-medium">VTOP Password
              <input name="vtopPassword" type="password" required maxLength={200} autoComplete="current-password" className="mt-2 w-full rounded-xl border border-black/10 bg-[#fafaf7] px-3 py-2.5 outline-none focus:border-forest/50" />
            </label>
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-forest-soft p-3 text-xs leading-relaxed text-forest">
            <ShieldCheck size={16} className="mt-0.5 shrink-0" />
            <p>Your VTOP password is used only to sign in and is not saved. Your VBottom password remains separate.</p>
          </div>
          {state.message && <p role="status" className={state.success ? "text-sm text-emerald-700" : "text-sm text-red-600"}>{state.message}</p>}
          <button disabled={pending} className="flex min-h-11 items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
            {pending ? <LoaderCircle size={16} className="animate-spin" /> : <Link2 size={16} />}
            {pending ? "Connecting…" : "Connect VTOP"}
          </button>
        </form>
      )}
    </section>
  );
}
