import { z } from "zod";

const texto = (max: number) => z.string().max(max, `O texto não pode exceder ${max} caracteres.`);
const dataOpcional = z.union([z.literal(""), z.iso.date("Indique uma data válida.")]);
const causa = z.enum(["dependencia_terceiros", "falta_recurso", "prioridade_mudou", "esquecimento", "outro"]);
const estado = z.enum(["", "feito", "parcial", "nao_feito"]);

export const rascunhoSchema = z.object({
  pendentes: z.array(z.object({
    id: z.uuid(),
    top3Id: z.uuid(),
    tarefa: texto(500),
    resultadoEsperado: texto(500),
    vezesAdiada: z.number().int().nonnegative(),
    estado,
    motivo: texto(500),
    tipoCausa: z.union([z.literal(""), causa]),
    novaData: dataOpcional,
    precisaDo: z.boolean().nullable(),
    precisaDoDetalhe: texto(500),
    incluirTop3: z.boolean(),
  })).max(3),
  resultados: z.array(z.object({ descricao: texto(500), valor: texto(120) })).max(3),
  abertos: z.array(z.object({
    tarefa: texto(500), dono: texto(120), prazo: dataOpcional, proximoPasso: texto(500),
  })).max(50),
  bloqueios: z.array(z.object({
    descricao: texto(500), urgencia: z.enum(["", "baixa", "media", "alta"]),
    mitigacao: texto(500), precisaDo: z.boolean().nullable(),
  })).max(50),
  top3: z.array(z.object({
    tarefa: texto(500), resultadoEsperado: texto(500), origemId: z.union([z.literal(""), z.uuid()]),
  })).max(3),
  resumoTexto: texto(20000),
});

export type Rascunho = z.infer<typeof rascunhoSchema>;

export function validarEtapa(dados: Rascunho, etapa: number, hoje: string, top3Bloqueado = false): string | null {
  if (etapa === 0) {
    for (const p of dados.pendentes) {
      if (!p.estado) return "Indique o estado de todos os pendentes de ontem.";
      if (p.estado !== "feito") {
        if (!p.motivo.trim() || !p.tipoCausa || !p.novaData) return "Indique o motivo, o tipo de causa e a nova data de cada pendente por concluir.";
        if (p.novaData < hoje) return "A nova data de conclusão não pode ser anterior a hoje.";
        if (p.precisaDo === null || (p.precisaDo && !p.precisaDoDetalhe.trim())) return "Indique se precisa da Direcção e, caso precise, em quê.";
      }
    }
  }
  if (etapa === 1 && (dados.resultados.length < 1 || dados.resultados.some((r) => !r.descricao.trim()))) {
    return "Indique entre um e três resultados do dia.";
  }
  if (etapa === 2 && dados.abertos.some((p) => !p.tarefa.trim() || !p.dono.trim() || !p.prazo || !p.proximoPasso.trim())) {
    return "Preencha a tarefa, o dono, o prazo e o próximo passo de cada pendente aberto.";
  }
  if (etapa === 3 && dados.bloqueios.some((b) => !b.descricao.trim() || !b.urgencia || !b.mitigacao.trim() || b.precisaDo === null)) {
    return "Preencha a descrição, a urgência, a mitigação e a necessidade da Direcção de cada bloqueio.";
  }
  if (etapa === 4) {
    if (dados.top3.length !== 3 || dados.top3.some((t) => !t.tarefa.trim() || !t.resultadoEsperado.trim())) {
      return "Preencha exactamente três tarefas e os respectivos resultados esperados.";
    }
    const origens = dados.pendentes
      .filter((p) => p.estado !== "" && p.estado !== "feito" && p.incluirTop3)
      .map((p) => p.top3Id);
    const utilizadas = dados.top3.map((t) => t.origemId).filter(Boolean);
    if (!top3Bloqueado && (origens.length !== utilizadas.length || origens.some((id) => !utilizadas.includes(id)) || new Set(utilizadas).size !== utilizadas.length)) {
      return "Confirme no Top 3 todas as continuações seleccionadas nos pendentes de ontem.";
    }
  }
  return null;
}

export function validarSubmissao(dados: unknown, hoje: string, top3Bloqueado = false) {
  const parsed = rascunhoSchema.safeParse(dados);
  if (!parsed.success) return { ok: false as const, erro: parsed.error.issues[0]?.message ?? "Os dados do relatório são inválidos." };
  for (let etapa = 0; etapa <= 4; etapa++) {
    const erro = validarEtapa(parsed.data, etapa, hoje, top3Bloqueado);
    if (erro) return { ok: false as const, erro };
  }
  return { ok: true as const, dados: parsed.data };
}

export function hojeLuanda() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Luanda", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (tipo: string) => parts.find((p) => p.type === tipo)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
