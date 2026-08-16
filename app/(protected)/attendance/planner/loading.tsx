export default function PlannerLoading() {
  return <div className="animate-pulse space-y-6" aria-label="Loading attendance planner"><div className="h-10 w-64 rounded-xl bg-black/[0.06]" /><div className="h-24 rounded-3xl bg-black/[0.05]" />{[1, 2].map(item => <div key={item} className="h-80 rounded-3xl bg-black/[0.05]" />)}</div>;
}
