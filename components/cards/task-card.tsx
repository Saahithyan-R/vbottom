import { Check } from "lucide-react";
import type { TaskItem } from "@/lib/types";
import { cn } from "@/lib/utils";

export function TaskCard({ task }: { task: TaskItem }) {
  return <article className="flex items-center gap-3 py-2.5"><span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-md border", task.completed ? "border-forest bg-forest text-white" : "border-black/20")}>{task.completed && <Check size={13} />}</span><div className="min-w-0 flex-1"><p className={cn("truncate text-sm font-medium", task.completed && "text-black/35 line-through")}>{task.title}</p><p className="mt-0.5 text-[11px] text-black/40">{task.category}{task.time ? ` · ${task.time}` : ""}</p></div></article>;
}
