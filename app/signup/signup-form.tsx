"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { AlertCircle, ArrowRight, KeyRound, LockKeyhole, Mail, UserRound } from "lucide-react";
import { signupAction } from "./actions";

function SubmitButton() {
  const { pending } = useFormStatus();
  return <button disabled={pending} className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-forest px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#173e2e] disabled:cursor-wait disabled:opacity-65">{pending ? "Creating account…" : "Create account"}{!pending && <ArrowRight size={16} />}</button>;
}

const inputClassName = "w-full rounded-xl border border-black/10 bg-[#fafaf7] py-3 pl-10 pr-3 outline-none transition focus:border-forest/50 focus:ring-2 focus:ring-forest/10";

export function SignupForm({ next }: { next?: string }) {
  const [state, action] = useActionState(signupAction, {});
  return <form action={action} className="mt-7 space-y-4">
    <input type="hidden" name="next" value={next ?? "/"} />
    <label className="block text-sm font-medium">Name<div className="relative mt-2"><UserRound className="absolute left-3 top-1/2 -translate-y-1/2 text-black/35" size={17} /><input name="name" type="text" autoComplete="name" required autoFocus minLength={2} maxLength={80} className={inputClassName} placeholder="Your name" /></div></label>
    <label className="block text-sm font-medium">Email address<div className="relative mt-2"><Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-black/35" size={17} /><input name="email" type="email" autoComplete="email" required maxLength={254} className={inputClassName} placeholder="you@example.com" /></div></label>
    <label className="block text-sm font-medium">Password<div className="relative mt-2"><LockKeyhole className="absolute left-3 top-1/2 -translate-y-1/2 text-black/35" size={17} /><input name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={200} className={inputClassName} placeholder="At least 12 characters" /></div></label>
    <label className="block text-sm font-medium">Confirm password<div className="relative mt-2"><LockKeyhole className="absolute left-3 top-1/2 -translate-y-1/2 text-black/35" size={17} /><input name="confirmPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={200} className={inputClassName} placeholder="Enter it again" /></div></label>
    <label className="block text-sm font-medium">Invitation code<div className="relative mt-2"><KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 text-black/35" size={17} /><input name="inviteCode" type="password" autoComplete="off" required maxLength={200} className={inputClassName} placeholder="Private invitation code" /></div></label>
    {state.error && <div role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="mt-0.5 shrink-0" size={16} />{state.error}</div>}
    <SubmitButton />
  </form>;
}
