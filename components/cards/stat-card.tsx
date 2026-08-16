import type { LucideIcon } from "lucide-react";
import { ArrowUpRight } from "lucide-react";

export function StatCard({ label, value, detail, icon: Icon, accent = false }: { label: string; value: string; detail: string; icon: LucideIcon; accent?: boolean }) {
  return <article className={accent ? "panel bg-forest p-6 text-white" : "panel p-6"}><div className="flex items-start justify-between"><div><p className={accent ? "text-xs font-medium text-white/65" : "eyebrow"}>{label}</p><p className="mt-3 text-4xl font-bold tracking-[-0.06em]">{value}</p></div><span className={accent ? "rounded-2xl bg-white/10 p-3" : "rounded-2xl bg-forest-soft p-3 text-forest"}><Icon size={19} /></span></div><p className={accent ? "mt-4 flex items-center gap-1 text-xs text-white/65" : "mt-4 flex items-center gap-1 text-xs text-black/45"}>{detail}<ArrowUpRight size={12} /></p></article>;
}
