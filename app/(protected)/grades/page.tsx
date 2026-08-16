import Link from "next/link";
import { AlertTriangle, BookOpen, Database, GraduationCap, History, Target } from "lucide-react";
import { PageHeading } from "@/components/layout/page-heading";
import { GradesSyncButton } from "@/components/grades/sync-button";
import { requireUser } from "@/lib/auth/session";
import { getVtopConnectionStateForUser, isVtopGradesProviderConfigured } from "@/lib/vtop/service";
import { getAcademicResults } from "@/services/grades-service";
import { updatedLabel } from "@/lib/date-format";

function value(value: number | undefined, digits = 1) {
  return value === undefined ? "Unavailable" : value.toFixed(digits).replace(/\.0$/, "");
}

export default async function GradesPage({ searchParams }: { searchParams: Promise<{ semester?: string }> }) {
  const user = await requireUser();
  const params = await searchParams;
  let results;
  let connectionState;
  try {
    [results, connectionState] = await Promise.all([getAcademicResults(user.id), getVtopConnectionStateForUser(user.id)]);
  } catch {
    return <><PageHeading title="Grades" description="Your results and semester history." /><div className="panel p-8 text-center"><Database className="mx-auto text-red-500" /><h2 className="mt-4 font-bold">Grades couldn’t be loaded</h2><p className="mt-2 text-sm text-black/45">Something went wrong while loading this page. Please try again.</p></div></>;
  }

  const providerConfigured = isVtopGradesProviderConfigured();
  const hasStoredResults = results.summary.cgpa !== undefined || results.semesters.length > 0;
  if (connectionState.status !== "connected" && !hasStoredResults) {
    const expired = connectionState.status === "expired";
    const invalid = connectionState.status === "invalid";
    return <><PageHeading title="Grades" description="Your results and semester history." /><div className="panel mx-auto max-w-2xl p-8 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-amber-50 text-amber-700"><AlertTriangle /></span><h2 className="mt-4 text-lg font-bold">{expired || invalid ? "Your VTOP connection has expired" : "Connect VTOP to view grades"}</h2><p className="mt-2 text-sm text-black/45">Reconnect VTOP to refresh your academic data.</p><Link href="/settings#academic-integration" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white">Open Settings</Link></div></>;
  }

  const selectedSemester = results.semesters.find(semester => semester.id === params.semester) ?? results.semesters[0];
  const { summary } = results;
  const remainingCredits = summary.creditsRequired !== undefined && summary.creditsEarned !== undefined ? Math.max(0, summary.creditsRequired - summary.creditsEarned) : undefined;
  const hasSummary = summary.cgpa !== undefined || summary.creditsEarned !== undefined || summary.creditsRequired !== undefined;

  return <><PageHeading title="Grades" description="Your CGPA, credit progress, semester results, and course grades." action={connectionState.status === "connected" ? <GradesSyncButton disabled={!providerConfigured} /> : undefined} />
    {connectionState.status !== "connected" && <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"><AlertTriangle size={18} className="mt-0.5 shrink-0" /><div><p className="font-semibold">Showing your saved grades</p><p className="mt-1 text-amber-800/70">Reconnect VTOP whenever you want to refresh them.</p></div></div>}
    {!providerConfigured && <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"><AlertTriangle size={18} className="mt-0.5 shrink-0" /><div><p className="font-semibold">Grade sync isn’t available</p><p className="mt-1 text-amber-800/70">Please try again after the VTOP connection has been configured.</p></div></div>}
    {!hasSummary && results.semesters.length === 0 ? <div className="panel p-10 text-center"><GraduationCap className="mx-auto text-black/25" /><h2 className="mt-4 font-bold">No academic results yet</h2><p className="mt-2 text-sm text-black/45">Connect VTOP and choose Sync Grades.</p></div> : <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><article className="panel bg-forest p-5 text-white"><div className="flex items-start justify-between"><div><p className="text-[11px] font-semibold uppercase tracking-wider text-white/55">Current CGPA</p><p className="mt-3 text-4xl font-bold tracking-[-0.06em]">{value(summary.cgpa, 2)}</p></div><GraduationCap className="text-lime" /></div><p className="mt-4 text-xs text-white/55">As shown in your academic record</p></article><article className="panel p-5"><p className="eyebrow">Credits earned</p><p className="mt-3 text-3xl font-bold tracking-[-0.05em]">{value(summary.creditsEarned)}</p><BookOpen className="mt-4 text-forest" size={18} /></article><article className="panel p-5"><p className="eyebrow">Credits required</p><p className="mt-3 text-3xl font-bold tracking-[-0.05em]">{value(summary.creditsRequired)}</p><Target className="mt-4 text-forest" size={18} /></article><article className="panel p-5"><p className="eyebrow">Remaining credits</p><p className="mt-3 text-3xl font-bold tracking-[-0.05em]">{value(remainingCredits)}</p><p className="mt-4 text-xs text-black/40">{updatedLabel(summary.lastSyncedAt)}</p></article></section>
      <section className="panel p-5"><div className="mb-5 flex items-center gap-2"><History size={18} className="text-forest" /><h2 className="font-bold">Semester history</h2></div>{results.semesters.length === 0 ? <p className="text-sm text-black/40">No semester-level result history was provided.</p> : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{results.semesters.map(semester => <Link key={semester.id} href={`/grades?semester=${encodeURIComponent(semester.id)}`} className={selectedSemester?.id === semester.id ? "rounded-2xl border border-forest/30 bg-forest/[0.04] p-4" : "rounded-2xl border border-black/[0.07] p-4 hover:bg-black/[0.015]"}><div className="flex items-start justify-between gap-3"><div><p className="font-bold">{semester.name}</p>{semester.academicPeriod && <p className="mt-1 text-xs text-black/40">{semester.academicPeriod}</p>}</div><span className="rounded-lg bg-forest-soft px-2.5 py-1 text-sm font-bold text-forest">SGPA {semester.sgpa === undefined ? "—" : semester.sgpa.toFixed(2)}</span></div><div className="mt-4 flex gap-4 text-xs text-black/45"><span>{semester.courseCount} courses</span><span>{semester.creditsEarned !== undefined ? `${semester.creditsEarned} earned credits` : `${semester.courseCredits} course credits`}</span></div></Link>)}</div>}</section>
      {selectedSemester && <section className="panel overflow-hidden"><div className="flex flex-col gap-2 border-b border-black/[0.06] p-5 sm:flex-row sm:items-end sm:justify-between"><div><p className="eyebrow">Course grades</p><h2 className="mt-1 font-bold">{selectedSemester.name}</h2></div><div className="flex gap-4 text-xs text-black/45"><span>SGPA: {selectedSemester.sgpa === undefined ? "Not provided" : selectedSemester.sgpa.toFixed(2)}</span>{selectedSemester.cgpa !== undefined && <span>CGPA snapshot: {selectedSemester.cgpa.toFixed(2)}</span>}</div></div>{selectedSemester.grades.length === 0 ? <p className="p-8 text-center text-sm text-black/40">No course grades were provided for this semester.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-black/[0.025] text-xs uppercase tracking-wider text-black/40"><tr><th className="px-5 py-3">Course</th><th className="px-5 py-3">Credits</th><th className="px-5 py-3">Grade</th><th className="px-5 py-3">Grade point</th></tr></thead><tbody className="divide-y divide-black/[0.06]">{selectedSemester.grades.map(grade => <tr key={grade.id}><td className="px-5 py-4"><p className="font-semibold">{grade.courseTitle}</p><p className="text-xs text-black/40">{grade.courseCode}</p></td><td className="px-5 py-4">{grade.credits ?? "—"}</td><td className="px-5 py-4"><span className="rounded-lg bg-forest-soft px-3 py-1 font-bold text-forest">{grade.grade ?? "Not provided"}</span></td><td className="px-5 py-4 font-semibold">{grade.gradePoint ?? "—"}</td></tr>)}</tbody></table></div>}</section>}
    </div>}
  </>;
}
