import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getCurrentUser()) redirect("/");
  const { next } = await searchParams;
  const safeNext = next?.startsWith("/") && !next.startsWith("//") ? next : undefined;
  const signupHref = safeNext ? `/signup?next=${encodeURIComponent(safeNext)}` : "/signup";
  return <main className="grid min-h-screen place-items-center bg-canvas p-5"><div className="w-full max-w-md"><div className="mb-6 flex items-center justify-center gap-2.5"><span className="grid h-10 w-10 place-items-center rounded-xl bg-forest text-sm font-bold text-white">vb</span><span className="text-xl font-bold tracking-[-0.04em]">vbottom</span></div><section className="panel p-7 sm:p-8"><p className="eyebrow">Private student workspace</p><h1 className="mt-2 text-3xl font-bold tracking-[-0.045em]">Welcome back.</h1><p className="mt-2 text-sm text-black/45">Sign in with your VBottom account. This is separate from your VTOP account.</p><LoginForm next={safeNext} /><p className="mt-5 text-center text-sm text-black/50">Need an account? <Link href={signupHref} className="font-semibold text-forest underline-offset-4 hover:underline">Create one</Link></p></section><p className="mt-5 text-center text-xs text-black/35">VBottom never asks for or stores your VTOP password.</p></div></main>;
}
