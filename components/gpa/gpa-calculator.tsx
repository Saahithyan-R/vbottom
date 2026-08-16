"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, BookOpen, Calculator, CheckCircle2, FlaskConical, Plus, Target, Trash2 } from "lucide-react";
import { calculateCgpa, calculateGpa, calculateTargetCgpa, simulateGpa } from "@/lib/gpa/calculations";
import { DEFAULT_VIT_GRADE_SCALE } from "@/lib/gpa/grade-scale";
import type { CalculatorCourse, CourseExclusionReason } from "@/lib/gpa/types";

interface GradeRecord { id: string; courseCode: string; courseTitle: string; credits?: number; grade?: string }
interface SemesterRecord { id: string; name: string; academicPeriod?: string; sgpa?: number; grades: GradeRecord[] }
interface ManualRow { id: string; courseCode: string; courseName: string; credits: string; grade: string }

const selectableGrades = DEFAULT_VIT_GRADE_SCALE.entries.filter(entry => !["A+", "B+"].includes(entry.grade));
const reasonText: Record<CourseExclusionReason, string> = {
  MISSING_CREDITS: "credits are missing", INVALID_CREDITS: "credits are invalid", ZERO_CREDITS: "it carries zero credits",
  MISSING_GRADE: "grade is missing", UNKNOWN_GRADE: "grade is not in the configured scale", NON_GPA_GRADE: "this grade does not contribute to GPA",
  UNSUPPORTED_GRADE: "A+/B+ are not defined in the official VIT scale",
};

function newRow(prefix: string): ManualRow { return { id: `${prefix}-${crypto.randomUUID()}`, courseCode: "", courseName: "", credits: "", grade: "" }; }
function asCourse(row: ManualRow): CalculatorCourse { return { id: row.id, courseCode: row.courseCode || undefined, courseName: row.courseName || row.courseCode || "Untitled course", credits: row.credits.trim() ? Number(row.credits) : undefined, grade: row.grade || undefined, source: "USER" }; }
function syncedCourse(grade: GradeRecord): CalculatorCourse { return { id: grade.id, courseCode: grade.courseCode, courseName: grade.courseTitle, credits: grade.credits, grade: grade.grade, source: "VTOP" }; }
function displayed(value: number | undefined) { return value === undefined || !Number.isFinite(value) ? "—" : value.toFixed(2); }

function CourseEditor({ rows, setRows, label }: { rows: ManualRow[]; setRows: (rows: ManualRow[]) => void; label: string }) {
  function update(id: string, field: keyof ManualRow, value: string) { setRows(rows.map(row => row.id === id ? { ...row, [field]: value } : row)); }
  return <div className="space-y-3">{rows.map((row, index) => <div key={row.id} className="grid gap-2 rounded-2xl border border-black/[0.07] p-3 md:grid-cols-[120px_1fr_100px_110px_40px]">
    <label className="text-[10px] font-bold uppercase tracking-wider text-black/35">Code<input aria-label={`${label} ${index + 1} code`} value={row.courseCode} onChange={event => update(row.id, "courseCode", event.target.value)} className="mt-1 w-full rounded-lg border border-black/10 px-3 py-2 text-sm font-medium normal-case tracking-normal text-black outline-none focus:border-forest" placeholder="BACSE202" /></label>
    <label className="text-[10px] font-bold uppercase tracking-wider text-black/35">Course<input aria-label={`${label} ${index + 1} name`} value={row.courseName} onChange={event => update(row.id, "courseName", event.target.value)} className="mt-1 w-full rounded-lg border border-black/10 px-3 py-2 text-sm font-medium normal-case tracking-normal text-black outline-none focus:border-forest" placeholder="Database Systems" /></label>
    <label className="text-[10px] font-bold uppercase tracking-wider text-black/35">Credits<input aria-label={`${label} ${index + 1} credits`} type="number" min="0" step="0.5" value={row.credits} onChange={event => update(row.id, "credits", event.target.value)} className="mt-1 w-full rounded-lg border border-black/10 px-3 py-2 text-sm font-medium normal-case tracking-normal text-black outline-none focus:border-forest" /></label>
    <label className="text-[10px] font-bold uppercase tracking-wider text-black/35">Grade<select aria-label={`${label} ${index + 1} grade`} value={row.grade} onChange={event => update(row.id, "grade", event.target.value)} className="mt-1 w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm font-medium normal-case tracking-normal text-black outline-none focus:border-forest"><option value="">Select</option>{selectableGrades.map(entry => <option key={entry.grade} value={entry.grade}>{entry.grade}{entry.points === undefined ? " · excluded" : ` · ${entry.points}`}</option>)}<option value="A+">A+ · unsupported</option><option value="B+">B+ · unsupported</option></select></label>
    <button type="button" aria-label={`Remove ${label} ${index + 1}`} onClick={() => setRows(rows.filter(item => item.id !== row.id))} className="mt-4 grid min-h-11 min-w-11 place-items-center rounded-xl text-black/35 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
  </div>)}</div>;
}

export function GpaCalculatorTool({ summary, semesters }: { summary: { cgpa?: number; creditsEarned?: number; creditsRequired?: number }; semesters: SemesterRecord[] }) {
  const [manualRows, setManualRows] = useState<ManualRow[]>([]);
  const [futureRows, setFutureRows] = useState<ManualRow[]>([]);
  const [selectedSemesterId, setSelectedSemesterId] = useState(semesters[0]?.id ?? "");
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [currentCgpa, setCurrentCgpa] = useState(summary.cgpa?.toString() ?? "");
  const [completedCredits, setCompletedCredits] = useState(summary.creditsEarned?.toString() ?? "");
  const initialRemaining = summary.creditsRequired !== undefined && summary.creditsEarned !== undefined ? Math.max(0, summary.creditsRequired - summary.creditsEarned) : undefined;
  const [remainingCredits, setRemainingCredits] = useState(initialRemaining?.toString() ?? "");
  const [targetCgpa, setTargetCgpa] = useState("9");

  const selectedSemester = semesters.find(semester => semester.id === selectedSemesterId) ?? semesters[0];
  const selectedCourses = useMemo(() => selectedSemester?.grades.map(syncedCourse) ?? [], [selectedSemester]);
  const allSyncedCourses = useMemo(() => semesters.flatMap(semester => semester.grades.map(syncedCourse)), [semesters]);
  const manual = useMemo(() => calculateGpa(manualRows.map(asCourse)), [manualRows]);
  const historicalCgpa = useMemo(() => calculateCgpa(allSyncedCourses, { expectedCompletedCredits: summary.creditsEarned }), [allSyncedCourses, summary.creditsEarned]);
  const simulation = useMemo(() => simulateGpa({ courses: selectedCourses, gradeOverrides: overrides, addedCourses: futureRows.map(asCourse) }), [futureRows, overrides, selectedCourses]);
  const target = useMemo(() => {
    const current = Number(currentCgpa); const completed = Number(completedCredits); const remaining = Number(remainingCredits); const wanted = Number(targetCgpa);
    const unchanged = current === summary.cgpa && completed === summary.creditsEarned;
    return calculateTargetCgpa({ currentCgpa: current, completedCredits: completed, remainingCredits: remaining, targetCgpa: wanted, earnedGradePoints: unchanged && historicalCgpa.enoughUnderlyingData && historicalCgpa.totalCredits === completed ? historicalCgpa.earnedGradePoints : undefined });
  }, [completedCredits, currentCgpa, historicalCgpa, remainingCredits, summary.cgpa, summary.creditsEarned, targetCgpa]);
  const currentSemesterCalculation = calculateGpa(selectedCourses);
  const currentSemesterGpa = selectedSemester?.sgpa ?? (currentSemesterCalculation.complete ? currentSemesterCalculation.gpa : undefined);
  const change = simulation.current.gpa !== undefined && simulation.projected.gpa !== undefined ? simulation.projected.gpa - simulation.current.gpa : undefined;

  return <div className="space-y-6">
    <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <article className="panel bg-forest p-5 text-white"><p className="text-[11px] font-bold uppercase tracking-wider text-white/55">Current CGPA</p><p className="mt-3 text-4xl font-bold tracking-[-0.06em]">{displayed(summary.cgpa)}</p><p className="mt-3 text-xs text-white/55">From your academic record</p></article>
      <article className="panel p-5"><p className="eyebrow">Calculated from grades</p><p className="mt-3 text-3xl font-bold tracking-[-0.05em]">{historicalCgpa.enoughUnderlyingData ? displayed(historicalCgpa.gpa) : "—"}</p><p className="mt-3 text-xs text-black/40">{historicalCgpa.enoughUnderlyingData ? `${historicalCgpa.totalCredits} GPA-bearing credits` : "Grade history is incomplete or ambiguous"}</p></article>
      <article className="panel p-5"><p className="eyebrow">Credits earned</p><p className="mt-3 text-3xl font-bold tracking-[-0.05em]">{summary.creditsEarned ?? "—"}</p><p className="mt-3 text-xs text-black/40">Academic summary</p></article>
      <article className="panel p-5"><p className="eyebrow">Credits remaining</p><p className="mt-3 text-3xl font-bold tracking-[-0.05em]">{initialRemaining ?? "—"}</p><p className="mt-3 text-xs text-black/40">Required minus earned credits</p></article>
    </section>

    <section className="panel p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><div className="flex items-center gap-2"><Calculator size={18} className="text-forest" /><h2 className="font-bold">Semester GPA calculator</h2></div><p className="mt-1 text-sm text-black/45">Add temporary courses to explore your GPA. These changes are not saved.</p></div><button type="button" onClick={() => setManualRows([...manualRows, newRow("manual")])} className="flex min-h-11 items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white"><Plus size={16} />Add course</button></div>
      <div className="mt-5">{manualRows.length ? <CourseEditor rows={manualRows} setRows={setManualRows} label="calculator course" /> : <button type="button" onClick={() => setManualRows([newRow("manual")])} className="w-full rounded-2xl border border-dashed border-black/10 p-8 text-sm text-black/40 hover:bg-black/[0.015]">Add your first course to calculate a semester GPA</button>}</div>
      <div className="mt-5 grid gap-3 sm:grid-cols-3"><div className="rounded-2xl bg-forest-soft p-4"><p className="eyebrow">Calculated GPA</p><p className="mt-2 text-3xl font-bold text-forest">{displayed(manual.gpa)}</p></div><div className="rounded-2xl bg-black/[0.025] p-4"><p className="eyebrow">Included credits</p><p className="mt-2 text-3xl font-bold">{manual.totalCredits}</p></div><div className="rounded-2xl bg-black/[0.025] p-4"><p className="eyebrow">Quality points</p><p className="mt-2 text-3xl font-bold">{manual.earnedGradePoints.toFixed(2)}</p></div></div>
      {manual.excluded.length > 0 && <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"><p className="font-semibold">Excluded from this calculation</p><ul className="mt-2 space-y-1">{manual.excluded.map(course => <li key={course.id}>• {course.courseName}: {reasonText[course.exclusionReason!]}</li>)}</ul></div>}
      {manual.duplicateCourseCodes.length > 0 && <p className="mt-3 text-xs text-amber-700">Repeated course codes are preserved and included separately: {manual.duplicateCourseCodes.join(", ")}. VBottom does not assume VIT’s attempt-replacement decision.</p>}
    </section>

    <section className="panel p-5">
      <div className="flex items-center gap-2"><Target size={18} className="text-forest" /><h2 className="font-bold">CGPA target</h2></div><p className="mt-1 text-sm text-black/45">Find the average grade point needed across your remaining credits.</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[
        ["Current CGPA", currentCgpa, setCurrentCgpa], ["Target CGPA", targetCgpa, setTargetCgpa], ["Credits completed", completedCredits, setCompletedCredits], ["Credits remaining", remainingCredits, setRemainingCredits],
      ].map(([label, value, setter]) => <label key={label as string} className="text-[10px] font-bold uppercase tracking-wider text-black/35">{label as string}<input type="number" min="0" max={(label as string).includes("CGPA") ? 10 : undefined} step={(label as string).includes("CGPA") ? 0.01 : 0.5} value={value as string} onChange={event => (setter as (value: string) => void)(event.target.value)} className="mt-1 w-full rounded-xl border border-black/10 px-3 py-3 text-base font-semibold normal-case tracking-normal text-black outline-none focus:border-forest" /></label>)}</div>
      <div className={`mt-5 rounded-2xl p-5 ${target.status === "NOT_ACHIEVABLE" || target.status === "INVALID" ? "bg-red-50 text-red-800" : "bg-forest-soft text-forest"}`}><div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-[10px] font-bold uppercase tracking-wider opacity-60">Required future GPA</p><p className="mt-1 text-4xl font-bold tracking-[-0.05em]">{displayed(target.requiredFutureAverage)}</p><p className="mt-2 text-xs opacity-65">Maximum possible GPA: {target.maximumPossibleAverage.toFixed(2)}</p></div><div className="flex items-center gap-2 text-sm font-bold"><CheckCircle2 size={20} />{target.status.replaceAll("_", " ")}</div></div>{target.reason && <p className="mt-3 text-xs opacity-70">{target.reason}</p>}</div>
    </section>

    <section className="panel p-5">
      <div className="flex items-center gap-2"><FlaskConical size={18} className="text-forest" /><h2 className="font-bold">What-if simulator</h2></div><p className="mt-1 text-sm text-black/45">Try different grades without changing your academic record.</p>
      {semesters.length === 0 ? <div className="mt-5 rounded-2xl border border-dashed border-black/10 p-8 text-center text-sm text-black/40">No synchronized semester history is available. The manual GPA and target calculators above still work.</div> : <>
        <div className="mt-5 flex flex-wrap gap-2">{semesters.map(semester => { const result = calculateGpa(semester.grades.map(syncedCourse)); const semesterGpa = semester.sgpa ?? (result.complete ? result.gpa : undefined); return <button type="button" key={semester.id} onClick={() => { setSelectedSemesterId(semester.id); setOverrides({}); setFutureRows([]); }} className={selectedSemester?.id === semester.id ? "min-h-11 rounded-xl bg-forest px-4 py-3 text-left text-white" : "min-h-11 rounded-xl border border-black/[0.07] px-4 py-3 text-left hover:bg-black/[0.02]"}><span className="block text-sm font-bold">{semester.name}</span><span className="mt-1 block text-xs opacity-60">{semester.sgpa !== undefined ? "Recorded SGPA" : "Calculated GPA"}: {displayed(semesterGpa)} · {result.totalCredits} credits</span></button>; })}</div>
        <div className="mt-5 space-y-3 md:hidden">{selectedSemester?.grades.map(grade => <article key={grade.id} className="rounded-2xl border border-black/[0.07] p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{grade.courseTitle}</p><p className="mt-1 text-xs text-black/40">{grade.courseCode} · {grade.credits ?? "—"} credits</p></div><span className="rounded-lg bg-black/[0.04] px-3 py-1 text-sm font-bold">{grade.grade ?? "—"}</span></div><label className="mt-4 block text-[10px] font-bold uppercase tracking-wider text-black/40">Try grade<select aria-label={`Try grade for ${grade.courseCode}`} value={overrides[grade.id] ?? grade.grade ?? ""} onChange={event => setOverrides({ ...overrides, [grade.id]: event.target.value })} className="mt-1 min-h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-base font-semibold normal-case tracking-normal text-black outline-none focus:border-forest">{selectableGrades.map(entry => <option key={entry.grade} value={entry.grade}>{entry.grade}{entry.points === undefined ? " · excluded" : ` · ${entry.points}`}</option>)}</select></label></article>)}</div>
        <div className="mt-5 hidden md:block"><table className="w-full text-left text-sm"><thead className="bg-black/[0.025] text-[10px] uppercase tracking-wider text-black/40"><tr><th className="px-4 py-3">Course</th><th className="px-4 py-3">Credits</th><th className="px-4 py-3">Current grade</th><th className="px-4 py-3">Try grade</th></tr></thead><tbody className="divide-y divide-black/[0.06]">{selectedSemester?.grades.map(grade => <tr key={grade.id}><td className="px-4 py-3"><p className="font-semibold">{grade.courseTitle}</p><p className="text-xs text-black/40">{grade.courseCode}</p></td><td className="px-4 py-3">{grade.credits ?? "—"}</td><td className="px-4 py-3"><span className="rounded-lg bg-black/[0.04] px-3 py-1 font-bold">{grade.grade ?? "—"}</span></td><td className="px-4 py-3"><select aria-label={`Try grade for ${grade.courseCode}`} value={overrides[grade.id] ?? grade.grade ?? ""} onChange={event => setOverrides({ ...overrides, [grade.id]: event.target.value })} className="min-h-11 rounded-lg border border-black/10 bg-white px-3 py-2 font-semibold outline-none focus:border-forest">{selectableGrades.map(entry => <option key={entry.grade} value={entry.grade}>{entry.grade}{entry.points === undefined ? " · excluded" : ` · ${entry.points}`}</option>)}</select></td></tr>)}</tbody></table></div>
        <div className="mt-5 flex flex-col gap-3 border-t border-black/[0.06] pt-5 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-bold">Add hypothetical future courses</p><p className="text-xs text-black/40">These rows exist only in this browser tab.</p></div><button type="button" onClick={() => setFutureRows([...futureRows, newRow("future")])} className="flex items-center gap-2 rounded-xl border border-black/10 px-4 py-2.5 text-sm font-semibold"><Plus size={16} />Add future course</button></div>{futureRows.length > 0 && <div className="mt-4"><CourseEditor rows={futureRows} setRows={setFutureRows} label="future course" /></div>}
        {simulation.projected.excluded.length > 0 && <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800"><p className="font-semibold">Excluded from the projection</p>{simulation.projected.excluded.map(course => <p className="mt-1" key={course.id}>• {course.courseName}: {reasonText[course.exclusionReason!]}</p>)}</div>}
        <div className="mt-5 grid gap-3 sm:grid-cols-3"><div className="rounded-2xl bg-black/[0.025] p-4"><p className="eyebrow">Current GPA</p><p className="mt-2 text-3xl font-bold">{displayed(currentSemesterGpa)}</p></div><div className="rounded-2xl bg-forest-soft p-4"><p className="eyebrow">Projected GPA</p><p className="mt-2 text-3xl font-bold text-forest">{displayed(simulation.projected.gpa)}</p></div><div className="rounded-2xl bg-black/[0.025] p-4"><p className="eyebrow">Change</p><p className={`mt-2 text-3xl font-bold ${(change ?? 0) >= 0 ? "text-emerald-700" : "text-red-600"}`}>{change === undefined ? "—" : `${change >= 0 ? "+" : ""}${change.toFixed(2)}`}</p></div></div>
      </>}
    </section>

    <section className="panel p-5"><div className="flex items-start gap-3"><BookOpen size={18} className="mt-0.5 shrink-0 text-forest" /><div><h2 className="font-bold">Configured grade scale</h2><p className="mt-1 text-sm text-black/45">{DEFAULT_VIT_GRADE_SCALE.name}. GPA-bearing: S 10, A 9, B 8, C 7, D 6, E 5, F 0, N/N1–N4 0. W, U, P, and Y are excluded. A+ and B+ are explicitly unsupported because they are not defined in VIT’s official FFCS scale.</p></div></div>{historicalCgpa.duplicateCourseCodes.length > 0 && <div className="mt-4 flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800"><AlertTriangle size={15} className="shrink-0" />Repeated VTOP course attempts are shown separately. Calculated CGPA is withheld because replacement rules are not present in the synchronized data.</div>}</section>
  </div>;
}
