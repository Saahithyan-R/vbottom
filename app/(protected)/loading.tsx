export default function AppLoading() {
  return <div className="animate-pulse space-y-7" aria-label="Loading"><div className="h-10 w-72 rounded-xl bg-black/[0.06]" /><div className="grid gap-4 md:grid-cols-3">{[1,2,3].map(item => <div key={item} className="h-36 rounded-2xl bg-black/[0.05]" />)}</div><div className="h-80 rounded-2xl bg-black/[0.05]" /></div>;
}
