"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, BookOpenCheck, CalendarDays, CheckSquare2, Clock3, GraduationCap, House, LogOut, Menu, Settings, Sigma, UsersRound, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/app/login/actions";
import type { SessionUser } from "@/lib/auth/session";

const primary = [
  { href: "/", label: "Home", icon: House },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/attendance", label: "Attendance", icon: BarChart3 },
  { href: "/gpa-cgpa", label: "GPA", icon: Sigma },
];
const secondary = [
  { href: "/schedule", label: "Schedule", icon: Clock3 },
  { href: "/assignments", label: "Assignments", icon: BookOpenCheck },
  { href: "/grades", label: "Grades", icon: GraduationCap },
  { href: "/staff", label: "Staff", icon: UsersRound },
  { href: "/tasks", label: "Tasks", icon: CheckSquare2 },
  { href: "/attendance/planner", label: "Attendance planner", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/attendance") return pathname === "/attendance";
  return pathname.startsWith(href);
}

export function MobileNavigation({ user }: { user: SessionUser }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const moreActive = secondary.some((item) => isActive(pathname, item.href)) || pathname === "/attendance/planner";

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button aria-label="Close menu" className="absolute inset-0 bg-black/35 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <section role="dialog" aria-modal="true" aria-labelledby="more-menu-title" className="absolute inset-x-0 bottom-0 rounded-t-[2rem] bg-white p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] shadow-2xl">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-black/15" />
            <div className="mb-4 flex items-center justify-between">
              <div><p id="more-menu-title" className="text-xl font-bold tracking-tight">More</p><p className="mt-0.5 text-sm text-black/50">{user.name ?? "Student"}</p></div>
              <button aria-label="Close menu" className="grid min-h-11 min-w-11 place-items-center rounded-full bg-black/[0.05]" onClick={() => setOpen(false)}><X size={20} /></button>
            </div>
            <nav className="grid grid-cols-2 gap-2" aria-label="More navigation">
              {secondary.map((item) => {
                const Icon = item.icon;
                const active = isActive(pathname, item.href);
                return <Link key={item.href} href={item.href} prefetch onClick={() => setOpen(false)} className={cn("flex min-h-14 items-center gap-3 rounded-2xl px-4 text-sm font-semibold", active ? "bg-forest-soft text-forest" : "bg-black/[0.035] text-ink")} aria-current={active ? "page" : undefined}><Icon size={19} />{item.label}</Link>;
              })}
            </nav>
            <form action={logoutAction} className="mt-3"><button className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-red-700"><LogOut size={18} />Sign out</button></form>
          </section>
        </div>
      )}
      <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-black/[0.08] bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_30px_rgba(23,33,27,.08)] backdrop-blur-xl lg:hidden">
        {primary.map((item) => {
          const Icon = item.icon;
          const active = isActive(pathname, item.href);
          return <Link key={item.href} href={item.href} prefetch className={cn("flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold", active ? "text-forest" : "text-black/45")} aria-current={active ? "page" : undefined}><Icon size={21} strokeWidth={active ? 2.4 : 1.8} /><span>{item.label}</span></Link>;
        })}
        <button onClick={() => setOpen(true)} aria-expanded={open} aria-controls="more-menu-title" className={cn("flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold", moreActive || open ? "text-forest" : "text-black/45")}><Menu size={21} /><span>More</span></button>
      </nav>
    </>
  );
}
