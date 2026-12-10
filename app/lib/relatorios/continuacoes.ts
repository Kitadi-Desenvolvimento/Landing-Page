import type { Rascunho } from "./validacao.ts";

export function reconciliarContinuacoes(dados: Rascunho): Rascunho {
  const activos = dados.pendentes.filter((p) => p.estado && p.estado !== "feito" && p.incluirTop3);
  const top3 = dados.top3.filter((t) => !t.origemId || activos.some((p) => p.top3Id === t.origemId));
  for (const p of activos) {
    if (top3.some((t) => t.origemId === p.top3Id)) continue;
    const vazio = top3.findIndex((t) => !t.origemId && !t.tarefa.trim() && !t.resultadoEsperado.trim());
    const item = { tarefa: p.tarefa, resultadoEsperado: p.resultadoEsperado, origemId: p.top3Id };
    if (vazio >= 0) top3[vazio] = item;
    else if (top3.length < 3) top3.push(item);
  }
  return { ...dados, top3 };
}
