import { cn } from "@/lib/utils";

export function Progress({ value, className, indicatorClassName }: { value: number; className?: string; indicatorClassName?: string }) {
  return <div className={cn("h-1.5 overflow-hidden rounded-full bg-black/[0.07]", className)}><div className={cn("h-full rounded-full bg-forest", indicatorClassName)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>;
}
