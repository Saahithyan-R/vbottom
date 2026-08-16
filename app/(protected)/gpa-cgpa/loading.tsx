export default function GpaLoading() {
  return <div className="animate-pulse space-y-6" aria-label="Loading GPA tools"><div className="h-10 w-64 rounded-xl bg-black/[0.06]" /><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[1, 2, 3, 4].map(item => <div key={item} className="h-32 rounded-3xl bg-black/[0.05]" />)}</div><div className="h-72 rounded-3xl bg-black/[0.05]" /></div>;
}
