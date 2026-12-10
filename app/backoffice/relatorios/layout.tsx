import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "../../lib/supabase/server";
import BackofficeShell from "../backoffice-shell";
import RelatoriosTabs from "./relatorios-tabs";

export default async function RelatoriosLayout({ children }: { children: React.ReactNode }) {
  const db = await createSupabaseServerClient();
  const { data } = await db.auth.getUser();
  const role = data.user?.app_metadata.role;
  if (!data.user || (role !== "admin" && role !== "manager" && role !== "collaborator")) redirect("/backoffice/login");
  return (
    <BackofficeShell activeSection="relatorios" email={data.user.email ?? ""} role={role}>
      <RelatoriosTabs admin={role === "admin"} />
      {children}
    </BackofficeShell>
  );
}
