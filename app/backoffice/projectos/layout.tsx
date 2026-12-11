import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "../../lib/supabase/server";
import BackofficeShell from "../backoffice-shell";

export default async function ProjectosLayout({ children }: { children: React.ReactNode }) {
  const db = await createSupabaseServerClient();
  const { data } = await db.auth.getUser();
  const role = data.user?.app_metadata.role;
  if (!data.user || (role !== "admin" && role !== "manager" && role !== "collaborator")) redirect("/backoffice/login");
  return <BackofficeShell activeSection="projectos" email={data.user.email ?? ""} role={role}>{children}</BackofficeShell>;
}
