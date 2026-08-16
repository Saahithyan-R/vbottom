export default function AttendanceLoading() {
  return <div className="animate-pulse space-y-6" aria-label="Loading attendance"><div className="h-10 w-64 rounded-xl bg-black/[0.06]" /><div className="grid gap-4 md:grid-cols-3">{[1,2,3].map(item => <div key={item} className="h-28 rounded-2xl bg-black/[0.05]" />)}</div><div className="h-96 rounded-2xl bg-black/[0.05]" /></div>;
}
