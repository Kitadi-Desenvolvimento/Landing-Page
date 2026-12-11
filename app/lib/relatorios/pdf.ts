import { criarPdfDocumento } from "../pdf-documento.ts";
import type { Rascunho } from "./validacao.ts";

export type RelatorioPdf = {
  data: string;
  nome: string;
  funcao: string;
  estado: string;
  semaforo: string | null;
  motivo: string | null;
  dados: Rascunho;
};

const causas: Record<string, string> = {
  dependencia_terceiros: "Dependência de terceiros", falta_recurso: "Falta de recurso",
  prioridade_mudou: "Prioridade mudou", esquecimento: "Esquecimento", outro: "Outro",
};
const urgencias: Record<string, string> = { baixa: "Baixa", media: "Média", alta: "Alta" };

function dataPT(data: string) {
  const [ano, mes, dia] = data.split("-");
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : "—";
}

export function secoesRelatorio(r: RelatorioPdf) {
  const p = r.dados.pendentes.map((item) => {
    const estado = item.estado === "feito" ? "Feito" : item.estado === "parcial" ? "Parcial" : item.estado === "nao_feito" ? "Não feito" : "Por preencher";
    const texto = [`${estado} — ${item.tarefa || "Tarefa por preencher"}`];
    if (item.estado === "parcial" || item.estado === "nao_feito") {
      texto.push(`Motivo: ${item.motivo || "—"} | Causa: ${causas[item.tipoCausa] || "—"} | Nova data: ${dataPT(item.novaData)}`);
      texto.push(`Precisa da DO: ${item.precisaDo === null ? "—" : item.precisaDo ? `Sim — ${item.precisaDoDetalhe || "—"}` : "Não"} | Incluir no Top 3: ${item.incluirTop3 ? "Sim" : "Não"}`);
    }
    return texto.join("\n");
  });
  return [
    { titulo: "Resumo revisto", itens: r.dados.resumoTexto ? [r.dados.resumoTexto] : [] },
    { titulo: "Pendentes de ontem", itens: p },
    { titulo: "Resultados do dia", itens: r.dados.resultados.map((x) => `${x.descricao || "Por preencher"}${x.valor ? ` — ${x.valor}` : ""}`) },
    { titulo: "Pendentes abertos", itens: r.dados.abertos.map((x) => `${x.tarefa || "Por preencher"} | Dono: ${x.dono || "—"} | Prazo: ${dataPT(x.prazo)} | Próximo passo: ${x.proximoPasso || "—"}`) },
    { titulo: "Bloqueios e riscos", itens: r.dados.bloqueios.map((x) => `${x.descricao || "Por preencher"} | Urgência: ${urgencias[x.urgencia] || "—"} | Mitigação: ${x.mitigacao || "—"} | Precisa da DO: ${x.precisaDo === null ? "—" : x.precisaDo ? "Sim" : "Não"}`) },
    { titulo: "Top 3 de amanhã", itens: r.dados.top3.map((x, i) => `${i + 1}. ${x.tarefa || "Por preencher"} — Resultado esperado: ${x.resultadoEsperado || "—"}`) },
  ];
}

export async function criarPdfRelatorio(relatorio: RelatorioPdf) {
  const cor = relatorio.semaforo ? relatorio.semaforo.charAt(0).toUpperCase() + relatorio.semaforo.slice(1) : "Não calculado";
  return criarPdfDocumento({
    titulo: "Relatório diário",
    tituloFicheiro: `Relatório diário - ${relatorio.data}`,
    cabecalho: [
      { texto: `${dataPT(relatorio.data)}  |  ${relatorio.nome}  |  ${relatorio.funcao || "Função não definida"}` },
      { texto: `${relatorio.estado === "submetido" ? "Submetido" : "Rascunho"}  |  Semáforo: ${cor}${relatorio.motivo ? ` — ${relatorio.motivo}` : ""}`, discreto: true },
    ],
    secoes: secoesRelatorio(relatorio).map((secao) => ({ ...secao, semRecuo: secao.titulo === "Resumo revisto" })),
  });
}
