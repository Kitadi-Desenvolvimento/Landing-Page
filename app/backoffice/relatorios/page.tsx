import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "../../lib/supabase/server";
import { hojeLuanda } from "../../lib/relatorios/validacao";
import { obterDashboard } from "./actions";
import DashboardRelatorios from "./dashboard";

export default async function RelatoriosPage({ searchParams }: { searchParams: Promise<{ periodo?: string; data?: string }> }) {
  const db = await createSupabaseServerClient();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) redirect("/backoffice/login");
  if (auth.user.app_metadata.role !== "admin") redirect("/backoffice/relatorios/novo");

  const query = await searchParams;
  const periodo = z.enum(["day", "week", "month"]).safeParse(query.periodo ?? "day");
  const data = z.iso.date().safeParse(query.data ?? hojeLuanda());
  if (!periodo.success || !data.success) {
    return <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">Seleccione um período e uma data válidos.</p>;
  }
  const dashboard = await obterDashboard(periodo.data, data.data);
  return <DashboardRelatorios data={data.data} periodo={periodo.data} dashboard={dashboard} />;
}
