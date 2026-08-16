import { Search } from "lucide-react";
import Link from "next/link";
import { Sidebar } from "./sidebar";
import { MobileNavigation } from "./mobile-navigation";
import type { SessionUser } from "@/lib/auth/session";

export function AppShell({ children, user }: { children: React.ReactNode; user: SessionUser }) {
  return (
    <div className="min-h-screen">
      <Sidebar user={user} />
      <div className="lg:pl-[17rem]">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-black/[0.06] bg-canvas/90 px-4 backdrop-blur-md lg:top-4 lg:mx-6 lg:mt-4 lg:rounded-3xl lg:border lg:bg-white/90 lg:px-6 lg:shadow-card">
          <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-xl focus:bg-white focus:px-4 focus:py-2">
            Skip to content
          </a>
          <Link href="/" prefetch className="flex items-center gap-2 lg:hidden">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-forest text-xs font-bold text-white">vb</span>
            <span className="font-bold tracking-[-0.04em]">vbottom</span>
          </Link>
          <div className="relative hidden w-full max-w-xs md:block">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-black/35" size={16} />
            <input aria-label="Search" placeholder="Search courses and tasks" className="min-h-11 w-full rounded-2xl border-0 bg-black/[0.035] py-2 pl-9 pr-3 text-sm outline-none ring-1 ring-black/[0.04] focus:ring-forest/30" />
          </div>
          <span className="ml-auto rounded-full bg-forest-soft px-3 py-1.5 text-xs font-semibold text-forest">Fall 2026–27</span>
        </header>
        <main id="main-content" className="mx-auto max-w-[1440px] p-4 pb-28 sm:p-5 sm:pb-28 lg:px-6 lg:py-8">
          {children}
        </main>
      </div>
      <MobileNavigation user={user} />
    </div>
  );
}
