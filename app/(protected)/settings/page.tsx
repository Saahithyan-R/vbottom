import { PageHeading } from "@/components/layout/page-heading";
import { VtopIntegrationCard } from "@/components/settings/vtop-integration-card";
import { requireUser } from "@/lib/auth/session";
import { getVtopConnectionForUser } from "@/lib/vtop/service";

const fieldClass = "mt-2 min-h-11 w-full rounded-xl border border-black/10 bg-[#fafaf7] px-3 py-2.5 text-black/60";

export default async function SettingsPage() {
  const user = await requireUser();
  const connection = await getVtopConnectionForUser(user.id);
  return <><PageHeading title="Settings" description="Manage your profile and VTOP connection." /><div className="mx-auto max-w-4xl space-y-6"><section id="profile" className="panel p-5 sm:p-6"><h2 className="text-lg font-bold">Profile</h2><p className="mt-1 text-sm text-black/45">The account details used across VBottom.</p><div className="mt-6 grid gap-5 sm:grid-cols-2"><label className="text-sm font-medium">Full name<input readOnly defaultValue={user.name ?? ""} className={fieldClass} /></label><label className="text-sm font-medium">Registration number<input readOnly defaultValue={user.registrationNumber ?? "Not set"} className={fieldClass} /></label><label className="text-sm font-medium sm:col-span-2">Email address<input readOnly defaultValue={user.email} className={fieldClass} /></label></div></section><VtopIntegrationCard connection={connection ? { authorizedId: connection.authorizedId, semesterId: connection.semesterId, expiresAt: connection.expiresAt.toISOString() } : null} /></div></>;
}
