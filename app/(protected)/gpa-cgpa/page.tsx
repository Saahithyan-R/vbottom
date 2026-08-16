import { PageHeading } from "@/components/layout/page-heading";
import { GpaCalculatorTool } from "@/components/gpa/gpa-calculator";
import { requireUser } from "@/lib/auth/session";
import { getAcademicResults } from "@/services/grades-service";

export default async function GpaPage() {
  const user = await requireUser();
  const results = await getAcademicResults(user.id);
  return <>
    <PageHeading title="GPA / CGPA tools" description="Calculate semester GPA, compare synchronized history, simulate grades, and plan a target CGPA without modifying VTOP records." />
    <GpaCalculatorTool
      summary={{ cgpa: results.summary.cgpa, creditsEarned: results.summary.creditsEarned, creditsRequired: results.summary.creditsRequired }}
      semesters={results.semesters.map(semester => ({ id: semester.id, name: semester.name, academicPeriod: semester.academicPeriod, sgpa: semester.sgpa, grades: semester.grades }))}
    />
  </>;
}
