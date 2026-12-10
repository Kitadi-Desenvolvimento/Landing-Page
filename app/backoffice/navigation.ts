import type { BackofficeRole, DashboardSection } from "./dashboard-data.ts";

export function podeAbrirSecao(role: BackofficeRole, section: DashboardSection) {
  return role === "admin" || section === "objectives" || section === "relatorios" ||
    (role === "manager" && section === "team");
}

export function caminhoSecao(section: DashboardSection, targetId?: string | null) {
  if (section === "relatorios") return "/backoffice/relatorios";
  const params = new URLSearchParams({ section });
  if (targetId) params.set("focus", targetId);
  return `/backoffice?${params}`;
}
