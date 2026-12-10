export type RelatorioDashboard = {
  id: string;
  colaborador_id: string;
  data: string;
  estado: "rascunho" | "submetido";
  semaforo: "verde" | "amarelo" | "vermelho" | null;
  semaforo_motivo: string | null;
  submetido_em: string | null;
};

export function consolidarDashboard(
  relatorios: readonly RelatorioDashboard[],
  avaliacoes: readonly { estado: "feito" | "parcial" | "nao_feito" | null }[],
  activos: readonly string[],
) {
  const submetidos = relatorios.filter((r) => r.estado === "submetido");
  const pessoasQueSubmeteram = new Set(submetidos.map((r) => r.colaborador_id));
  return {
    submetidos: submetidos.length,
    rascunhos: relatorios.length - submetidos.length,
    pessoas: pessoasQueSubmeteram.size,
    activosSemSubmissao: activos.filter((id) => !pessoasQueSubmeteram.has(id)).length,
    verde: submetidos.filter((r) => r.semaforo === "verde").length,
    amarelo: submetidos.filter((r) => r.semaforo === "amarelo").length,
    vermelho: submetidos.filter((r) => r.semaforo === "vermelho").length,
    feitos: avaliacoes.filter((p) => p.estado === "feito").length,
    parciais: avaliacoes.filter((p) => p.estado === "parcial").length,
    naoFeitos: avaliacoes.filter((p) => p.estado === "nao_feito").length,
  };
}
