import { z } from "zod";

const texto = z.string().trim().min(1, "Campo obrigatório.").max(10000);
const nome = z.string().trim().min(1, "Campo obrigatório.").max(300);
const data = z.iso.date("Indique uma data válida.");
const id = z.uuid("Seleccione um registo válido.");
const dinheiro = z.number().int().safe().nonnegative();

export const dipSchema = z.object({
  identificacao: z.object({
    nome,
    clienteId: id,
    area: nome,
    patrocinadorId: id,
    gestorId: id,
    inicio: data,
    fim: data,
    prioridade: z.enum(["baixa", "media", "alta"]),
  }).refine((value) => value.fim >= value.inicio, {
    path: ["fim"],
    message: "A data de fim não pode ser anterior ao início.",
  }),
  contexto: texto,
  justificacao: texto,
  alinhamentoEstrategico: texto,
  objectivos: z.array(z.object({
    id, descricao: nome, indicador: nome,
    meta: z.string().trim().regex(/^-?\d+(?:[.,]\d+)?$/, "Indique uma meta numérica.").refine((value) => Number.isFinite(Number(value.replace(",", "."))) && Math.abs(Number(value.replace(",", "."))) <= 1e15, "A meta está fora do intervalo permitido."),
    unidade: z.string().trim().max(120),
  })).min(1, "Indique pelo menos um objectivo."),
  ambito: z.object({ dentro: texto, fora: texto }),
  entregaveis: z.array(z.object({ id, descricao: nome, responsavelId: id, prazo: data })).min(1, "Indique pelo menos uma entrega."),
  marcos: z.array(z.object({ id, descricao: nome, responsavelId: id, data: data })).min(1, "Indique pelo menos uma etapa importante."),
  equipa: z.array(z.object({ userId: id, papel: nome })).min(1, "Indique pelo menos um membro da equipa."),
  raci: z.array(z.object({
    entregavelId: id,
    responsavelId: id,
    aprovadorId: id,
    consultados: z.array(id),
    informados: z.array(id),
  })).min(1, "Indique as responsabilidades para cada entrega."),
  orcamento: z.object({
    categorias: z.array(z.object({ nome, valorCentimos: dinheiro })).min(1, "Indique pelo menos uma categoria."),
    reservaCentimos: dinheiro,
  }),
  partesInteressadas: texto,
  riscos: z.array(z.object({ id, descricao: nome, mitigacao: texto, responsavelId: id })),
  riscosObservacoes: texto,
  pressupostos: texto,
  restricoes: texto,
  criteriosSucesso: texto,
  governacaoComunicacao: texto,
  gestaoAlteracoes: texto,
}).superRefine((value, ctx) => {
  const equipaIds = new Set(value.equipa.map((membro) => membro.userId));
  const entregaveisIds = new Set(value.entregaveis.map((entregavel) => entregavel.id));
  if (equipaIds.size !== value.equipa.length) {
    ctx.addIssue({ code: "custom", path: ["equipa"], message: "Cada membro deve aparecer apenas uma vez." });
  }
  if (entregaveisIds.size !== value.entregaveis.length) {
    ctx.addIssue({ code: "custom", path: ["entregaveis"], message: "As entregas devem ser diferentes." });
  }
  if (new Set(value.marcos.map((marco) => marco.id)).size !== value.marcos.length) {
    ctx.addIssue({ code: "custom", path: ["marcos"], message: "As etapas devem ser diferentes." });
  }
  if (new Set(value.objectivos.map((objectivo) => objectivo.id)).size !== value.objectivos.length) {
    ctx.addIssue({ code: "custom", path: ["objectivos"], message: "Os objectivos devem ser distintos." });
  }
  value.entregaveis.forEach((entregavel, index) => {
    if (!equipaIds.has(entregavel.responsavelId)) {
      ctx.addIssue({ code: "custom", path: ["entregaveis", index, "responsavelId"], message: "O responsável deve fazer parte da equipa." });
    }
  });
  value.marcos.forEach((marco, index) => {
    if (!equipaIds.has(marco.responsavelId)) {
      ctx.addIssue({ code: "custom", path: ["marcos", index, "responsavelId"], message: "O responsável deve fazer parte da equipa." });
    }
  });
  if (new Set(value.riscos.map((risco) => risco.id)).size !== value.riscos.length) {
    ctx.addIssue({ code: "custom", path: ["riscos"], message: "Os riscos devem ser distintos." });
  }
  value.riscos.forEach((risco, index) => {
    if (!equipaIds.has(risco.responsavelId)) {
      ctx.addIssue({ code: "custom", path: ["riscos", index, "responsavelId"], message: "O responsável deve fazer parte da equipa." });
    }
  });
  const raciEntregaveis = value.raci.map((linha) => linha.entregavelId);
  if (new Set(raciEntregaveis).size !== raciEntregaveis.length ||
      raciEntregaveis.length !== entregaveisIds.size ||
      raciEntregaveis.some((entregavelId) => !entregaveisIds.has(entregavelId))) {
    ctx.addIssue({ code: "custom", path: ["raci"], message: "Indique as responsabilidades para cada entrega." });
  }
  value.raci.forEach((linha, index) => {
    if ([linha.responsavelId, linha.aprovadorId, ...linha.consultados, ...linha.informados].some((userId) => !equipaIds.has(userId))) {
      ctx.addIssue({ code: "custom", path: ["raci", index], message: "As pessoas escolhidas devem fazer parte da equipa." });
    }
  });
  const total = value.orcamento.categorias.reduce((sum, item) => sum + item.valorCentimos, value.orcamento.reservaCentimos);
  if (!Number.isSafeInteger(total)) {
    ctx.addIssue({ code: "custom", path: ["orcamento"], message: "O total do orçamento é demasiado elevado." });
  }
});

export type Dip = z.infer<typeof dipSchema>;

const camposPorEtapa: readonly (readonly string[])[] = [
  ["identificacao", "contexto", "justificacao", "alinhamentoEstrategico"],
  ["equipa"],
  ["objectivos", "ambito", "entregaveis", "raci"],
  ["marcos", "orcamento"],
  ["partesInteressadas", "riscos", "riscosObservacoes", "pressupostos", "restricoes", "criteriosSucesso", "governacaoComunicacao", "gestaoAlteracoes"],
] as const;

export function validarDip(input: unknown) {
  const result = dipSchema.safeParse(input);
  if (result.success) return { valido: true as const, dados: result.data };
  return {
    valido: false as const,
    erros: result.error.issues.map((issue) => ({
      campo: issue.path.map(String).join("."),
      mensagem: issue.message,
    })),
  };
}

export function validarEtapaDip(input: unknown, etapa: number) {
  const resultado = validarDip(input);
  if (resultado.valido) return { valido: true as const, erros: [] };
  const campos = camposPorEtapa[etapa];
  const erros = etapa === camposPorEtapa.length || !campos
    ? resultado.erros
    : resultado.erros.filter((erro) => campos.includes(erro.campo.split(".")[0]));
  return { valido: erros.length === 0, erros };
}
