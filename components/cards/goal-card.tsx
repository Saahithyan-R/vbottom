import { Target } from "lucide-react";
import type { GoalItem } from "@/lib/types";
import { Progress } from "@/components/ui/progress";

export function GoalCard({ goal }: { goal: GoalItem }) {
  return <article className="rounded-xl bg-[#f7f8f3] p-3.5"><div className="flex items-center gap-2"><Target size={15} className="text-forest" /><p className="text-sm font-semibold">{goal.title}</p></div><Progress value={goal.progress} className="mt-3" /><p className="mt-2 text-[11px] text-black/40">{goal.target}</p></article>;
}
