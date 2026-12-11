import { z } from "zod";
import { compararOrcamento, compararPrazos } from "./calculos.ts";
import type { Dip } from "./dip.ts";
import type { DadosDocumento } from "./conteudo.ts";
import { formatKzInput } from "../money.ts";

const texto = z.string().trim().min(1, "Campo obrigatório.").max(10000);
const opcional = z.string().trim().max(10000);
export const licoesSchema = z.object({
  ambitoRealizado: texto,
  desvioAmbito: texto,
  correuBem: texto,
  correuMal: texto,
  causas: texto,
  mitigacaoRiscos: texto,
  recomendacoes: z.array(z.object({ accao: texto, responsavelId: z.uuid() })).min(1, "Indique pelo menos uma recomendação."),
  avaliacaoEquipa: opcional,
  avaliacaoCliente: opcional,
});
export type Licoes = z.infer<typeof licoesSchema>;

export type ExecucaoLicoes = {
  fimReal: string;
  gastoCentimos: number;
  entregaveis: { id: string; estado: string; data_real: string | null }[];
  resultados: { id: string; realizado: number | null }[];
  riscos: { descricao: string; mitigacao: string; estado: string; origem: string }[];
};

export function secoesLicoes(dip: Dip, licoes: Licoes, execucao: ExecucaoLicoes, documento: DadosDocumento) {
  const planeado = dip.orcamento.categorias.reduce((sum, item) => sum + item.valorCentimos, dip.orcamento.reservaCentimos);
  const orcamento = compararOrcamento(planeado, execucao.gastoCentimos);
  const prazo = compararPrazos(dip.identificacao.fim, execucao.fimReal);
  const nome = (id: string) => {
    const pessoa = documento.nomes[id]?.trim();
    if (!pessoa) throw new Error("Não foi possível identificar um responsável das lições aprendidas.");
    return pessoa;
  };
  const entregaveis = dip.entregaveis.map((e) => {
    const actual = execucao.entregaveis.find((a) => a.id === e.id);
    if (!actual) throw new Error("Falta informação sobre uma entrega.");
    return `${e.descricao} | Previsto: ${e.prazo} | Estado: ${actual.estado} | Data real: ${actual.data_real || "Não concluído"}`;
  });
  const objectivos = dip.objectivos.map((o) => {
    const resultado = execucao.resultados.find((r) => r.id === o.id);
    if (!resultado || resultado.realizado === null || !Number.isFinite(resultado.realizado)) {
      throw new Error("Registe o resultado real de todos os objectivos.");
    }
    const meta = Number(o.meta.replace(",", "."));
    return `${o.descricao} | ${o.indicador} | Meta: ${o.meta} ${o.unidade} | Realizado: ${resultado.realizado} ${o.unidade} | Desvio: ${resultado.realizado - meta} ${o.unidade}`;
  });
  return [
    { titulo: "Resumo do projecto", itens: [`${documento.codigo} | ${dip.identificacao.nome} | Cliente: ${documento.cliente} | Documento de início v${documento.versao}`, `Área: ${dip.identificacao.area} | Gestor: ${nome(dip.identificacao.gestorId)} | Pessoa que aprova: ${nome(dip.identificacao.patrocinadorId)}`] },
    { titulo: "Planeado versus realizado", itens: [
      `Prazo previsto: ${prazo.planeado} | Conclusão real: ${prazo.realizado} | Desvio: ${prazo.desvioDias} dias`,
      `Orçamento previsto: ${formatKzInput(orcamento.planeado)} Kz | Gasto: ${formatKzInput(orcamento.realizado)} Kz | Desvio: ${formatKzInput(orcamento.desvio)} Kz${orcamento.percentual === null ? " | Percentagem: não aplicável (previsto zero)" : ` | Desvio percentual: ${orcamento.percentual.toFixed(2)}%`}`,
      `Âmbito previsto: ${dip.ambito.dentro}`, `Âmbito realizado: ${licoes.ambitoRealizado}`, `Desvio de âmbito: ${licoes.desvioAmbito}`,
    ] },
    { titulo: "Entregas previstas e realizadas", itens: entregaveis },
    { titulo: "Resultados dos objectivos", itens: objectivos },
    { titulo: "O que correu bem", itens: [licoes.correuBem] },
    { titulo: "O que correu mal e causas", itens: [licoes.correuMal, licoes.causas] },
    { titulo: "Problemas e prevenção", itens: [licoes.mitigacaoRiscos, ...execucao.riscos.map((r) => `${r.descricao} | ${r.origem === "execucao" ? "Não previsto no documento inicial" : "Previsto no documento inicial"} | Estado: ${r.estado} | Como prevenir: ${r.mitigacao}`)] },
    { titulo: "Recomendações", itens: licoes.recomendacoes.map((r) => `${r.accao} | Responsável: ${nome(r.responsavelId)}`) },
    { titulo: "Avaliação", itens: [`Equipa: ${licoes.avaliacaoEquipa || "Não aplicável"}`, `Cliente: ${licoes.avaliacaoCliente || "Não aplicável"}`] },
    { titulo: "Aprovação final", itens: [`Aprovado por: ${documento.aprovadoPor} | Data: ${new Intl.DateTimeFormat("pt-PT", { timeZone: "Africa/Luanda", dateStyle: "short", timeStyle: "short" }).format(new Date(documento.aprovadoEm))} (Luanda)`, `Código de verificação: ${documento.codigoVerificacao}`] },
  ];
}
