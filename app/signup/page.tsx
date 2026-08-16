import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { SignupForm } from "./signup-form";

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getCurrentUser()) redirect("/");
  const { next } = await searchParams;
  const safeNext = next?.startsWith("/") && !next.startsWith("//") ? next : undefined;
  const loginHref = safeNext ? `/login?next=${encodeURIComponent(safeNext)}` : "/login";

  return <main className="grid min-h-screen place-items-center bg-canvas p-5 py-10"><div className="w-full max-w-md"><div className="mb-6 flex items-center justify-center gap-2.5"><span className="grid h-10 w-10 place-items-center rounded-xl bg-forest text-sm font-bold text-white">vb</span><span className="text-xl font-bold tracking-[-0.04em]">vbottom</span></div><section className="panel p-7 sm:p-8"><p className="eyebrow">Private student workspace</p><h1 className="mt-2 text-3xl font-bold tracking-[-0.045em]">Create your account.</h1><p className="mt-2 text-sm text-black/45">Use the invitation code shared by the VBottom administrator. Your account remains separate from VTOP.</p><SignupForm next={safeNext} /><p className="mt-5 text-center text-sm text-black/50">Already have an account? <Link href={loginHref} className="font-semibold text-forest underline-offset-4 hover:underline">Sign in</Link></p></section><p className="mt-5 text-center text-xs text-black/35">VBottom never asks for or stores your VTOP password.</p></div></main>;
}
