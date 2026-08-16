import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export function SectionHeader({ title, subtitle, href }: { title: string; subtitle?: string; href?: string }) {
  return <div className="mb-4 flex items-end justify-between gap-3"><div><h2 className="text-lg font-bold tracking-[-0.025em]">{title}</h2>{subtitle && <p className="mt-0.5 text-xs text-black/45">{subtitle}</p>}</div>{href && <Link href={href} className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl px-2 text-xs font-semibold text-forest">View all <ArrowUpRight size={13} /></Link>}</div>;
}
