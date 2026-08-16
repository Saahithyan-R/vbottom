"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { AlertCircle, ArrowRight, LockKeyhole, Mail } from "lucide-react";
import { loginAction } from "./actions";

function SubmitButton() {
  const { pending } = useFormStatus();
  return <button disabled={pending} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-forest px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#173e2e] disabled:cursor-wait disabled:opacity-65">{pending ? "Signing in…" : "Sign in"}{!pending && <ArrowRight size={16} />}</button>;
}

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(loginAction, {});
  return <form action={action} className="mt-7 space-y-4">
    <input type="hidden" name="next" value={next ?? "/"} />
    <label className="block text-sm font-medium">Email address<div className="relative mt-2"><Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-black/35" size={17} /><input name="email" type="email" autoComplete="email" required autoFocus className="w-full rounded-xl border border-black/10 bg-[#fafaf7] py-3 pl-10 pr-3 outline-none transition focus:border-forest/50 focus:ring-2 focus:ring-forest/10" placeholder="you@example.com" /></div></label>
    <label className="block text-sm font-medium">Password<div className="relative mt-2"><LockKeyhole className="absolute left-3 top-1/2 -translate-y-1/2 text-black/35" size={17} /><input name="password" type="password" autoComplete="current-password" required className="w-full rounded-xl border border-black/10 bg-[#fafaf7] py-3 pl-10 pr-3 outline-none transition focus:border-forest/50 focus:ring-2 focus:ring-forest/10" placeholder="Your password" /></div></label>
    {state.error && <div role="alert" className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={16} />{state.error}</div>}
    <SubmitButton />
  </form>;
}
