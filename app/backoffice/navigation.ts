import type { BackofficeRole, DashboardSection } from "./dashboard-data.ts";

export function podeAbrirSecao(role: BackofficeRole, section: DashboardSection) {
  if (section === "orcamentacao") return role === "admin" || role === "manager";
  return role === "admin" || section === "objectives" || section === "relatorios" || section === "projectos" ||
    (role === "manager" && section === "team");
}

export function caminhoSecao(section: DashboardSection, targetId?: string | null) {
  if (section === "relatorios") return "/backoffice/relatorios";
  if (section === "projectos") return targetId ? `/backoffice/projectos/${encodeURIComponent(targetId)}` : "/backoffice/projectos";
  if (section === "orcamentacao") return "/backoffice/orcamentacao";
  const params = new URLSearchParams({ section });
  if (targetId) params.set("focus", targetId);
  return `/backoffice?${params}`;
}
