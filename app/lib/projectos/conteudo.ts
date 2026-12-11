import { formatKzInput } from "../money.ts";
import type { Dip } from "./dip.ts";

export type DadosDocumento = {
  codigo: string;
  versao: number;
  codigoVerificacao: string;
  cliente: string;
  nomes: Record<string, string>;
  aprovadoPor: string;
  aprovadoEm: string;
};

function dataPT(data: string) {
  const [ano, mes, dia] = data.split("-");
  return `${dia}/${mes}/${ano}`;
}

function nomePessoa(nomes: Record<string, string>, id: string) {
  const nome = nomes[id]?.trim();
  if (!nome) throw new Error("Não foi possível identificar uma pessoa do documento.");
  return nome;
}

export function secoesDip(dip: Dip, documento: DadosDocumento) {
  const pessoa = (id: string) => nomePessoa(documento.nomes, id);
  const nomes = (ids: string[]) => ids.length ? ids.map(pessoa).join(", ") : "Nenhum";
  const valor = (centimos: number) => `${formatKzInput(centimos)} Kz`;
  const total = dip.orcamento.categorias.reduce((sum, item) => sum + item.valorCentimos, dip.orcamento.reservaCentimos);
  return [
    { titulo: "Identificação", itens: [
      `Código: ${documento.codigo} | Versão: ${documento.versao}`,
      `Projecto: ${dip.identificacao.nome} | Cliente: ${documento.cliente} | Área: ${dip.identificacao.area}`,
      `Pessoa que aprova: ${pessoa(dip.identificacao.patrocinadorId)} | Gestor: ${pessoa(dip.identificacao.gestorId)}`,
      `Início: ${dataPT(dip.identificacao.inicio)} | Fim: ${dataPT(dip.identificacao.fim)} | Prioridade: ${dip.identificacao.prioridade === "media" ? "Média" : dip.identificacao.prioridade === "alta" ? "Alta" : "Baixa"}`,
    ] },
    { titulo: "Contexto e justificação", itens: [dip.contexto, dip.justificacao] },
    { titulo: "Alinhamento estratégico", itens: [dip.alinhamentoEstrategico] },
    { titulo: "Objectivos", itens: dip.objectivos.map((o) => `${o.descricao} | Indicador: ${o.indicador} | Meta: ${o.meta}${o.unidade ? ` ${o.unidade}` : ""}`) },
    { titulo: "O que está incluído e o que fica de fora", itens: [`Incluído: ${dip.ambito.dentro}`, `Fora do projecto: ${dip.ambito.fora}`] },
    { titulo: "Entregas", itens: dip.entregaveis.map((e) => `${e.descricao} | Responsável: ${pessoa(e.responsavelId)} | Prazo: ${dataPT(e.prazo)}`) },
    { titulo: "Etapas e datas", itens: dip.marcos.map((m) => `${m.descricao} | Responsável: ${pessoa(m.responsavelId)} | Data: ${dataPT(m.data)}`) },
    { titulo: "Equipa e papéis", itens: dip.equipa.map((m) => `${pessoa(m.userId)} | ${m.papel}`) },
    { titulo: "Responsabilidades por entrega", itens: dip.raci.map((r) => {
      const entregavel = dip.entregaveis.find((e) => e.id === r.entregavelId);
      if (!entregavel) throw new Error("As responsabilidades contêm uma entrega inválida.");
      return `${entregavel.descricao} | Responsável: ${pessoa(r.responsavelId)} | Aprovador: ${pessoa(r.aprovadorId)} | Consultados: ${nomes(r.consultados)} | Informados: ${nomes(r.informados)}`;
    }) },
    { titulo: "Orçamento", itens: [
      ...dip.orcamento.categorias.map((c) => `${c.nome}: ${valor(c.valorCentimos)}`),
      `Reserva para imprevistos: ${valor(dip.orcamento.reservaCentimos)}`,
      `Total: ${valor(total)}`,
    ] },
    { titulo: "Partes interessadas", itens: [dip.partesInteressadas] },
    { titulo: "Riscos e como prevenir", itens: [
      dip.riscosObservacoes,
      ...dip.riscos.map((r) => `${r.descricao} | Como prevenir: ${r.mitigacao} | Responsável: ${pessoa(r.responsavelId)}`),
    ] },
    { titulo: "O que considerámos como verdadeiro", itens: [dip.pressupostos] },
    { titulo: "Limites do projecto", itens: [dip.restricoes] },
    { titulo: "Critérios de sucesso", itens: [dip.criteriosSucesso] },
    { titulo: "Como a equipa se organiza e comunica", itens: [dip.governacaoComunicacao] },
    { titulo: "Como serão tratadas mudanças", itens: [dip.gestaoAlteracoes] },
    { titulo: "Aprovação", itens: [
      `Aprovado por: ${documento.aprovadoPor} | Data: ${new Intl.DateTimeFormat("pt-PT", { timeZone: "Africa/Luanda", dateStyle: "short", timeStyle: "short" }).format(new Date(documento.aprovadoEm))} (Luanda)`,
      `Código de verificação: ${documento.codigoVerificacao}`,
    ] },
  ];
}

