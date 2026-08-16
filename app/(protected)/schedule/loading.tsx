export default function ScheduleLoading() {
  return <div className="animate-pulse space-y-6" aria-label="Loading schedule"><div className="h-10 w-64 rounded-xl bg-black/[0.06]" /><div className="h-12 rounded-2xl bg-black/[0.05]" /><div className="grid gap-4 xl:grid-cols-5">{[1,2,3,4,5].map(item => <div key={item} className="h-80 rounded-2xl bg-black/[0.05]" />)}</div></div>;
}
