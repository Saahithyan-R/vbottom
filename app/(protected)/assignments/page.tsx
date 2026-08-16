import { CheckCircle2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { PageHeading } from "@/components/layout/page-heading";
import { requireUser } from "@/lib/auth/session";
import { getCalendarCourseOptions } from "@/services/calendar-service";
import { listUserAssignments } from "@/services/user-data-service";
import { createAssignmentAction, deleteAssignmentAction, toggleAssignmentAction, updateAssignmentAction } from "@/app/actions/user-data";

const inputClass = "min-h-11 w-full rounded-xl border border-black/10 bg-[#fafaf7] px-3 py-2.5 text-sm outline-none focus:border-forest/50";

export default async function AssignmentsPage() {
  const user = await requireUser();
  const [assignments, courses] = await Promise.all([listUserAssignments(user.id), getCalendarCourseOptions(user.id)]);

  return <>
    <PageHeading title="Assignments" description="Keep deadlines, course details, and submission status in one place." />
    <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
      <section className="panel p-5">
        <h2 className="mb-4 font-bold">Your assignments</h2>
        {assignments.length === 0 ? <p className="text-sm text-black/40">No assignments yet.</p> : <div className="space-y-3">{assignments.map(item => {
          const submitted = item.status === "SUBMITTED";
          return <article key={item.id} className="rounded-xl border border-black/[0.06] p-4">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2">{item.course && <span className="rounded-md bg-forest-soft px-2 py-1 text-[10px] font-bold text-forest">{item.course.code}</span>}<p className={submitted ? "font-semibold text-black/35 line-through" : "font-semibold"}>{item.title}</p></div>{item.description && <p className="mt-2 text-sm text-black/45">{item.description}</p>}<p className="mt-2 text-xs text-black/40">{item.dueAt ? `Due ${item.dueAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : "No due date"}</p></div>
              <form action={deleteAssignmentAction}><input type="hidden" name="id" value={item.id} /><button aria-label="Delete assignment" className="grid min-h-11 min-w-11 place-items-center rounded-xl text-black/30 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button></form>
            </div>
            <div className="mt-3 flex items-center justify-between">
              <form action={toggleAssignmentAction}><input type="hidden" name="id" value={item.id} /><input type="hidden" name="submitted" value={String(submitted)} /><button className="flex min-h-11 items-center gap-1.5 text-xs font-semibold text-forest">{submitted ? <><RotateCcw size={13} />Mark upcoming</> : <><CheckCircle2 size={13} />Mark submitted</>}</button></form>
              <details className="relative"><summary className="flex min-h-11 cursor-pointer list-none items-center text-xs font-semibold text-black/40">Edit</summary><form action={updateAssignmentAction} className="mt-3 w-[min(18rem,calc(100vw-4rem))] space-y-2 sm:w-72"><input type="hidden" name="id" value={item.id} /><input name="title" defaultValue={item.title} required className={inputClass} /><textarea name="description" defaultValue={item.description ?? ""} rows={2} className={inputClass} /><select name="courseId" defaultValue={item.courseId ?? ""} className={inputClass}><option value="">No course</option>{courses.map(course => <option key={course.id} value={course.id}>{course.code} — {course.name}</option>)}</select><input name="dueAt" type="datetime-local" defaultValue={item.dueAt?.toISOString().slice(0, 16)} className={inputClass} /><button className="min-h-11 rounded-xl bg-forest px-4 py-2 text-xs font-bold text-white">Save</button></form></details>
            </div>
          </article>;
        })}</div>}
      </section>
      <aside><form action={createAssignmentAction} className="panel space-y-3 p-5"><div className="flex items-center gap-2"><Plus size={18} className="text-forest" /><h2 className="font-bold">Track an assignment</h2></div><input name="title" required maxLength={200} placeholder="Assignment title" className={inputClass} /><textarea name="description" maxLength={1000} rows={3} placeholder="Notes (optional)" className={inputClass} /><select name="courseId" className={inputClass}><option value="">No course</option>{courses.map(course => <option key={course.id} value={course.id}>{course.code} — {course.name}</option>)}</select><input name="dueAt" type="datetime-local" aria-label="Due date" className={inputClass} /><button className="min-h-11 w-full rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white">Add assignment</button></form></aside>
    </div>
  </>;
}
