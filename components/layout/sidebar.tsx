"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, BookOpenCheck, CalendarDays, CheckSquare2, Clock3, GraduationCap, LayoutDashboard, LogOut, Settings, Sigma, UserRound, UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SessionUser } from "@/lib/auth/session";
import { logoutAction } from "@/app/login/actions";

const nav = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/attendance", label: "Attendance", icon: BarChart3 },
  { href: "/schedule", label: "Schedule", icon: Clock3 },
  { href: "/assignments", label: "Assignments", icon: BookOpenCheck },
  { href: "/grades", label: "Grades", icon: GraduationCap },
  { href: "/gpa-cgpa", label: "GPA / CGPA", icon: Sigma },
  { href: "/staff", label: "Staff", icon: UsersRound },
  { href: "/tasks", label: "Tasks", icon: CheckSquare2 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Sidebar({ user }: { user: SessionUser }) {
  const pathname = usePathname();
  return (
    <aside className="fixed inset-y-4 left-4 z-30 hidden w-60 flex-col rounded-[2rem] border border-black/[0.07] bg-white px-4 py-5 shadow-card lg:flex">
      <Link href="/" className="flex min-h-11 items-center gap-2.5 px-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-forest text-sm font-bold text-white shadow-sm">vb</span>
        <span className="text-xl font-bold tracking-[-0.045em]">vbottom</span>
      </Link>
      <p className="eyebrow mb-3 mt-8 px-3">Workspace</p>
      <nav className="space-y-1" aria-label="Main navigation">
        {nav.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} className={cn("flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition-colors", active ? "bg-forest text-white shadow-sm" : "text-black/55 hover:bg-forest-soft/70 hover:text-forest")} aria-current={active ? "page" : undefined}>
              <Icon size={18} strokeWidth={1.8} />{item.label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto rounded-3xl bg-forest-soft/80 p-3.5">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-forest"><UserRound size={18} /></span>
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{user.name ?? "Student"}</p><p className="truncate text-xs text-black/45">{user.registrationNumber ?? user.email}</p></div>
          <form action={logoutAction}><button aria-label="Sign out" title="Sign out" className="grid min-h-11 min-w-11 place-items-center rounded-xl text-black/40 transition hover:bg-white hover:text-ink"><LogOut size={17} /></button></form>
        </div>
      </div>
    </aside>
  );
}
