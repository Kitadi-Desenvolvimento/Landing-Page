"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { formatKzInput, parseKzMinorUnits } from "../../lib/money";
import {
  calcularOrcamento,
  categoriasOrcamento,
  percentagemEscaladaParaTexto,
  parsePercentagemEscalada,
  parseQuantidadeEscalada,
  quantidadeEscaladaParaTexto,
} from "../../lib/orcamentacao/calculos";
import { createSupabaseServerClient } from "../../lib/supabase/server";
import { rascunhoOrcamentoSchema } from "../../lib/orcamentacao/rascunho";

const uuid = z.uuid();
const texto = (limite: number) => z.string().trim().max(limite);
const categoria = z.enum(categoriasOrcamento);

const itemEntrada = z.object({
  categoria,
  descricao: texto(500).min(1),
  precoUnitario: z.string().max(40),
  quantidade: z.string().max(40),
  catalogoId: z.union([uuid, z.literal("")]).optional(),
});

const orcamentoEntrada = z.object({
  nome: texto(160).min(1),
  clienteId: uuid,
  projectoId: z.union([uuid, z.literal("")]),
  descricao: texto(5000),
  dataEvento: z.union([z.literal(""), z.iso.date()]),
  percentagemDespesasExtras: z.string().max(40),
  observacoes: texto(10000),
  itens: z.array(itemEntrada).max(500),
  regrasFiscais: z.array(uuid).max(30).refine((ids) => new Set(ids).size === ids.length, "Não seleccione a mesma regra fiscal mais de uma vez."),
});

const opcoesSchema = z.object({
  clientes: z.array(z.object({ id: uuid, nome: z.string() })),
  responsaveis: z.array(z.object({ id: uuid, nome: z.string().nullable() })),
  projectos: z.array(z.object({ id: uuid, codigo: z.string(), nome: z.string() })),
});

const regraSchema = z.object({
  id: uuid,
  nome: z.string(),
  natureza: z.enum(["iva", "retencao", "outro"]),
  percentagem: z.union([z.number(), z.string()]),
  base_tipo: z.enum(["valor_bruto", "valor_manual"]),
  base_fixa_centimos: z.union([z.number(), z.string()]).nullable().optional(),
  efeito: z.enum(["deducao", "acrescimo"]),
  activo: z.boolean(),
});

const catalogoSchema = z.object({
  id: uuid,
  nome: z.string(),
  descricao: z.string(),
  categoria,
  preco_referencia_centimos: z.number().nullable(),
  activo: z.boolean(),
});

const orcamentoSchema = z.object({
  id: uuid,
  codigo: z.string(),
  nome: z.string(),
  cliente_id: uuid,
  projecto_id: uuid.nullable(),
  descricao: z.string(),
  data_evento: z.string().nullable(),
  responsavel_id: uuid,
  estado: z.enum(["em_elaboracao", "finalizado"]),
  percentagem_despesas_extras: z.union([z.number(), z.string()]),
  total_facilitadores_centimos: z.number(),
  total_merchandising_centimos: z.number(),
  total_logistica_centimos: z.number(),
  subtotal_base_centimos: z.number(),
  despesas_extras_centimos: z.number(),
  valor_total_centimos: z.number(),
  observacoes: z.string(),
  criado_em: z.string(),
  actualizado_em: z.string(),
});

const itemGuardadoSchema = z.object({
  id: uuid,
  categoria,
  descricao: z.string(),
  preco_unitario_centimos: z.number(),
  quantidade: z.union([z.number(), z.string()]),
  subtotal_centimos: z.number(),
  catalogo_id: uuid.nullable(),
});

const componenteGuardadoSchema = z.object({
  id: uuid,
  descricao: z.string(),
  valor_bruto_centimos: z.number(),
  valor_disponivel_centimos: z.number(),
});

const impostoGuardadoSchema = z.object({
  id: uuid,
  componente_id: uuid,
  regra_id: uuid.nullable(),
  nome_snapshot: z.string(),
  natureza_snapshot: z.enum(["iva", "retencao", "outro"]),
  percentagem_snapshot: z.union([z.number(), z.string()]),
  base_tipo_snapshot: z.enum(["valor_bruto", "valor_manual"]),
  efeito_snapshot: z.enum(["deducao", "acrescimo"]),
  base_centimos: z.number(),
  valor_centimos: z.number(),
  modo: z.enum(["automatico", "manual"]),
});

function falha(error: { message: string; code?: string } | null, operacao: string): never | void {
  if (!error) return;
  if (error.code === "P0001" || error.code === "42501" || error.code === "23505") {
    throw new Error(error.message);
  }
  console.error(`[orcamentacao] ${operacao}`, error.code, error.message);
  throw new Error("Não foi possível concluir a operação. Confirme se a migração de Orçamentação foi aplicada.");
}

async function contexto() {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) throw new Error("Inicie sessão para aceder à Orçamentação.");
  const role = data.user.app_metadata.role;
  if (role !== "admin" && role !== "manager") {
    throw new Error("Não tem permissão para aceder à Orçamentação.");
  }
  return { db, user: data.user };
}

async function obterOpcoes(db: Awaited<ReturnType<typeof createSupabaseServerClient>>) {
  const { data, error } = await db.rpc("orcamentacao_opcoes");
  falha(error, "loading options");
  return opcoesSchema.parse(data);
}

function valorDeEntrada(value: string, rotulo: string) {
  const parsed = parseKzMinorUnits(value);
  if (parsed === null || parsed < 0) throw new Error(`${rotulo}: indique um valor válido, sem valores negativos.`);
  return parsed;
}

function prepararDados(input: unknown) {
  const parsed = orcamentoEntrada.parse(input);
  const extraEscalado = parsePercentagemEscalada(parsed.percentagemDespesasExtras);
  if (extraEscalado === null) throw new Error("A percentagem de Despesas Extras deve ser igual ou superior a zero.");

  const itens = parsed.itens.map((item, index) => {
    const precoUnitarioCentimos = valorDeEntrada(item.precoUnitario, `Preço do item ${index + 1}`);
    const quantidadeEscalada = parseQuantidadeEscalada(item.quantidade);
    if (quantidadeEscalada === null) throw new Error(`Quantidade inválida no item ${index + 1}.`);
    return {
      categoria: item.categoria,
      descricao: item.descricao,
      precoUnitarioCentimos,
      quantidade: quantidadeEscaladaParaTexto(quantidadeEscalada),
      catalogoId: item.catalogoId || null,
    };
  });

  return {
    nome: parsed.nome,
    clienteId: parsed.clienteId,
    projectoId: parsed.projectoId || null,
    descricao: parsed.descricao,
    dataEvento: parsed.dataEvento || null,
    percentagemDespesasExtras: percentagemEscaladaParaTexto(extraEscalado),
    observacoes: parsed.observacoes,
    itens,
    regrasFiscais: parsed.regrasFiscais,
  };
}

export async function listarOrcamentos() {
  const { db, user } = await contexto();
  const [orcamentos, opcoes, rascunhos] = await Promise.all([
    db.from("orcamentacao_orcamentos").select("*").order("criado_em", { ascending: false }).limit(1000),
    obterOpcoes(db),
    db.from("orcamentacao_rascunhos").select("id, orcamento_id, dados, revisao, actualizado_em").eq("autor_id", user.id).order("actualizado_em", { ascending: false }),
  ]);
  falha(orcamentos.error, "listing budgets");
  falha(rascunhos.error, "listing drafts");
  const rows = z.array(orcamentoSchema).parse(orcamentos.data);
  const drafts = z.array(z.object({ id: uuid, orcamento_id: uuid.nullable(), dados: rascunhoOrcamentoSchema, revisao: z.number().int(), actualizado_em: z.string() })).parse(rascunhos.data);
  return {
    rascunhos: drafts.filter((item) => item.orcamento_id === null),
    orcamentosComRascunho: drafts.flatMap((item) => item.orcamento_id ? [item.orcamento_id] : []),
    orcamentos: rows.map((row) => ({
      ...row,
      total_facilitadores_centimos: Number(row.total_facilitadores_centimos),
      total_merchandising_centimos: Number(row.total_merchandising_centimos),
      total_logistica_centimos: Number(row.total_logistica_centimos),
      subtotal_base_centimos: Number(row.subtotal_base_centimos),
      despesas_extras_centimos: Number(row.despesas_extras_centimos),
      valor_total_centimos: Number(row.valor_total_centimos),
      percentagem_despesas_extras: String(row.percentagem_despesas_extras),
      cliente_nome: opcoes.clientes.find((item) => item.id === row.cliente_id)?.nome ?? "Cliente indisponível",
      projecto_nome: row.projecto_id
        ? opcoes.projectos.find((item) => item.id === row.projecto_id)?.nome ?? "Projecto indisponível"
        : null,
      projecto_codigo: row.projecto_id
        ? opcoes.projectos.find((item) => item.id === row.projecto_id)?.codigo ?? null
        : null,
    })),
    opcoes,
  };
}

const rascunhoGuardadoSchema = z.object({
  id: uuid,
  dados: rascunhoOrcamentoSchema,
  revisao: z.number().int().positive(),
});

export async function dadosNovoOrcamento(rascunhoId?: string) {
  const { db, user } = await contexto();
  const [opcoes, catalogo, regras] = await Promise.all([
    obterOpcoes(db),
    db.from("orcamentacao_catalogo").select("*").order("categoria").order("nome"),
    db.from("orcamentacao_regras_fiscais").select("*").order("criado_em", { ascending: false }),
  ]);
  falha(catalogo.error, "loading catalogue");
  falha(regras.error, "loading tax settings");
  let rascunho: z.infer<typeof rascunhoGuardadoSchema> | null = null;
  if (rascunhoId) {
    const result = await db.from("orcamentacao_rascunhos").select("id, dados, revisao")
      .eq("autor_id", user.id).eq("id", uuid.parse(rascunhoId)).is("orcamento_id", null).maybeSingle();
    falha(result.error, "loading draft");
    if (!result.data) throw new Error("Rascunho não encontrado.");
    rascunho = rascunhoGuardadoSchema.parse(result.data);
  }
  return {
    rascunho,
    opcoes,
    catalogo: z.array(catalogoSchema).parse(catalogo.data).map((item) => ({
      ...item,
      preco_referencia_centimos: item.preco_referencia_centimos === null ? null : Number(item.preco_referencia_centimos),
    })),
    regras: z.array(regraSchema).parse(regras.data).map((regra) => ({
      ...regra,
      percentagem: String(regra.percentagem),
      base_fixa_centimos: regra.base_fixa_centimos == null ? null : Number(regra.base_fixa_centimos),
    })),
  };
}

export async function dadosEditarOrcamento(id: string) {
  const { db, user } = await contexto();
  const budgetId = uuid.parse(id);
  const [base, itens, componentes, opcoes, catalogo, regras, rascunho] = await Promise.all([
    db.from("orcamentacao_orcamentos").select("*").eq("id", budgetId).single(),
    db.from("orcamentacao_itens").select("*").eq("orcamento_id", budgetId).order("posicao"),
    db.from("orcamentacao_componentes").select("*").eq("orcamento_id", budgetId).order("posicao"),
    obterOpcoes(db),
    db.from("orcamentacao_catalogo").select("*").order("categoria").order("nome"),
    db.from("orcamentacao_regras_fiscais").select("*").order("criado_em", { ascending: false }),
    db.from("orcamentacao_rascunhos").select("id, dados, revisao").eq("autor_id", user.id).eq("orcamento_id", budgetId).maybeSingle(),
  ]);
  if (base.error?.code === "PGRST116") throw new Error("Orçamento não encontrado.");
  [base, itens, componentes, catalogo, regras, rascunho].forEach((result) => falha(result.error, "loading budget"));
  const budget = orcamentoSchema.parse(base.data);
  const savedItems = z.array(itemGuardadoSchema).parse(itens.data);
  const savedComponents = z.array(componenteGuardadoSchema).parse(componentes.data);
  const componentIds = savedComponents.map((item) => item.id);
  const impostosResult = componentIds.length
    ? await db.from("orcamentacao_impostos").select("*").in("componente_id", componentIds)
    : { data: [], error: null };
  falha(impostosResult.error, "loading fiscal components");
  const savedTaxes = z.array(impostoGuardadoSchema).parse(impostosResult.data);
  return {
    rascunho: rascunho.data ? rascunhoGuardadoSchema.parse(rascunho.data) : null,
    opcoes,
    catalogo: z.array(catalogoSchema).parse(catalogo.data).map((item) => ({
      ...item,
      preco_referencia_centimos: item.preco_referencia_centimos === null ? null : Number(item.preco_referencia_centimos),
    })),
    regras: z.array(regraSchema).parse(regras.data).map((regra) => ({
      ...regra,
      percentagem: String(regra.percentagem),
      base_fixa_centimos: regra.base_fixa_centimos == null ? null : Number(regra.base_fixa_centimos),
    })),
    orcamento: {
      ...budget,
      percentagem_despesas_extras: String(budget.percentagem_despesas_extras),
      total_facilitadores_centimos: Number(budget.total_facilitadores_centimos),
      total_merchandising_centimos: Number(budget.total_merchandising_centimos),
      total_logistica_centimos: Number(budget.total_logistica_centimos),
      subtotal_base_centimos: Number(budget.subtotal_base_centimos),
      despesas_extras_centimos: Number(budget.despesas_extras_centimos),
      valor_total_centimos: Number(budget.valor_total_centimos),
      itens: savedItems.map((item) => ({
        categoria: item.categoria,
        descricao: item.descricao,
        precoUnitario: formatKzInput(Number(item.preco_unitario_centimos)),
        precoUnitarioCentimos: Number(item.preco_unitario_centimos),
        quantidade: quantidadeEscaladaParaTexto(parseQuantidadeEscalada(String(item.quantidade)) ?? 0),
        subtotalCentimos: Number(item.subtotal_centimos),
        catalogoId: item.catalogo_id ?? "",
      })),
      componentes: savedComponents.map((component) => ({
        descricao: component.descricao,
        valorBruto: formatKzInput(Number(component.valor_bruto_centimos)),
        valorBrutoCentimos: Number(component.valor_bruto_centimos),
        valorDisponivelCentimos: Number(component.valor_disponivel_centimos),
        impostos: savedTaxes.filter((tax) => tax.componente_id === component.id).map((tax) => ({
          regraId: tax.regra_id ?? "",
          modo: tax.modo,
          nome: tax.nome_snapshot,
          natureza: tax.natureza_snapshot,
          percentagem: String(tax.percentagem_snapshot),
          baseTipo: tax.base_tipo_snapshot,
          efeito: tax.efeito_snapshot,
          base: formatKzInput(Number(tax.base_centimos)),
          baseCentimos: Number(tax.base_centimos),
          valor: formatKzInput(Number(tax.valor_centimos)),
          valorCentimos: Number(tax.valor_centimos),
        })),
      })),
    },
  };
}

export async function guardarRascunhoOrcamento(id: string, orcamentoId: string | null, revisao: number, input: unknown) {
  const { db } = await contexto();
  const { data, error } = await db.rpc("orcamentacao_guardar_rascunho", {
    p_id: uuid.parse(id),
    p_orcamento_id: orcamentoId === null ? null : uuid.parse(orcamentoId),
    p_revisao: z.number().int().nonnegative().parse(revisao),
    p_dados: rascunhoOrcamentoSchema.parse(input),
  });
  falha(error, "saving draft");
  return z.number().int().positive().parse(data);
}

export async function eliminarRascunhoOrcamento(id: string, revisao: number) {
  const { db } = await contexto();
  const { error } = await db.rpc("orcamentacao_eliminar_rascunho", {
    p_id: uuid.parse(id),
    p_revisao: z.number().int().positive().parse(revisao),
  });
  falha(error, "deleting draft");
  revalidatePath("/backoffice/orcamentacao");
}

export async function guardarOrcamento(id: string | null, input: unknown, rascunho?: { id: string; revisao: number }) {
  const { db } = await contexto();
  const budgetId = id === null ? null : uuid.parse(id);
  const dados = prepararDados(input);
  const { data: regrasData, error: regrasError } = dados.regrasFiscais.length
    ? await db.from("orcamentacao_regras_fiscais").select("*").in("id", dados.regrasFiscais)
    : { data: [], error: null };
  falha(regrasError, "loading selected fiscal rules");
  const regras = z.array(regraSchema).parse(regrasData).map((regra) => ({
    ...regra,
    percentagem: String(regra.percentagem),
    base_fixa_centimos: regra.base_fixa_centimos == null ? null : Number(regra.base_fixa_centimos),
  }));
  if (regras.length !== dados.regrasFiscais.length) throw new Error("Uma das configurações fiscais seleccionadas já não existe.");
  if (regras.some((regra) => regra.base_tipo === "valor_manual" && regra.base_fixa_centimos == null)) {
    throw new Error("Actualize a migração fiscal e configure a base fixa antes de usar esta regra.");
  }
  const operacional = calcularOrcamento(dados.itens, dados.percentagemDespesasExtras);
  const dadosParaGuardar = {
    ...dados,
    componentes: regras.length ? [{
      descricao: "Valor total operacional",
      valorBrutoCentimos: operacional.valorTotal,
      impostos: regras.map((regra) => ({
        regraId: regra.id,
        modo: "automatico",
        nome: regra.nome,
        natureza: regra.natureza,
        baseTipo: regra.base_tipo,
        efeito: regra.efeito,
        baseCentimos: regra.base_tipo === "valor_bruto" ? operacional.valorTotal : regra.base_fixa_centimos,
        valorCentimos: 0,
      })),
    }] : [],
  };
  const { data, error } = rascunho
    ? await db.rpc("orcamentacao_concluir_rascunho", {
      p_id: uuid.parse(rascunho.id), p_revisao: z.number().int().positive().parse(rascunho.revisao),
      p_orcamento_id: budgetId, p_dados: dadosParaGuardar,
    })
    : await db.rpc("orcamentacao_guardar", { p_id: budgetId, p_dados: dadosParaGuardar });
  falha(error, "saving budget");
  revalidatePath("/backoffice/orcamentacao");
  return uuid.parse(data);
}

export async function mudarEstadoOrcamento(id: string, estado: "em_elaboracao" | "finalizado") {
  const { db } = await contexto();
  const { error } = await db.rpc("orcamentacao_mudar_estado", {
    p_id: uuid.parse(id),
    p_estado: z.enum(["em_elaboracao", "finalizado"]).parse(estado),
  });
  falha(error, "changing budget state");
  revalidatePath("/backoffice/orcamentacao");
  revalidatePath(`/backoffice/orcamentacao/${id}`);
}

export async function duplicarOrcamento(id: string) {
  const { db } = await contexto();
  const { data, error } = await db.rpc("orcamentacao_duplicar", { p_id: uuid.parse(id) });
  falha(error, "duplicating budget");
  revalidatePath("/backoffice/orcamentacao");
  return uuid.parse(data);
}

export async function eliminarOrcamento(id: string) {
  const { db } = await contexto();
  const { error } = await db.rpc("orcamentacao_eliminar", { p_id: uuid.parse(id) });
  falha(error, "deleting budget");
  revalidatePath("/backoffice/orcamentacao");
}

export async function guardarItemCatalogo(input: {
  id?: string;
  nome: string;
  descricao: string;
  categoria: string;
  precoReferencia: string;
  activo: boolean;
}) {
  const { db } = await contexto();
  const parsed = z.object({
    id: uuid.optional(),
    nome: texto(180).min(1),
    descricao: texto(1000),
    categoria,
    precoReferencia: z.string().max(40),
    activo: z.boolean(),
  }).parse(input);
  const price = parsed.precoReferencia ? valorDeEntrada(parsed.precoReferencia, "Preço de referência") : null;
  const { data, error } = await db.rpc("orcamentacao_guardar_catalogo", {
    p_id: parsed.id ?? null,
    p_nome: parsed.nome,
    p_descricao: parsed.descricao,
    p_categoria: parsed.categoria,
    p_preco_centimos: price,
    p_activo: parsed.activo,
  });
  falha(error, "saving catalogue item");
  revalidatePath("/backoffice/orcamentacao");
  revalidatePath("/backoffice/orcamentacao/configuracoes");
  return uuid.parse(data);
}

export async function guardarRegraFiscal(input: {
  id?: string;
  nome: string;
  natureza: string;
  percentagem: string;
  baseTipo: string;
  baseFixa: string;
  efeito: string;
}) {
  const { db } = await contexto();
  const parsed = z.object({
    id: uuid.optional(),
    nome: texto(120).min(1),
    natureza: z.enum(["iva", "retencao", "outro"]),
    percentagem: z.string().max(40),
    baseTipo: z.enum(["valor_bruto", "valor_manual"]),
    baseFixa: z.string().max(40),
    efeito: z.enum(["deducao", "acrescimo"]),
  }).parse(input);
  const percentUnits = parsePercentagemEscalada(parsed.percentagem);
  if (percentUnits === null) throw new Error("A taxa deve ser igual ou superior a zero.");
  const baseFixaCentimos = parsed.baseTipo === "valor_manual"
    ? valorDeEntrada(parsed.baseFixa, "Base fixa")
    : null;
  const { data, error } = await db.rpc("orcamentacao_guardar_regra_fiscal", {
    p_id: parsed.id ?? null,
    p_nome: parsed.nome,
    p_natureza: parsed.natureza,
    p_percentagem: percentagemEscaladaParaTexto(percentUnits),
    p_base_tipo: parsed.baseTipo,
    p_base_fixa_centimos: baseFixaCentimos,
    p_efeito: parsed.efeito,
  });
  falha(error, "saving tax rule");
  revalidatePath("/backoffice/orcamentacao");
  revalidatePath("/backoffice/orcamentacao/configuracoes");
  return uuid.parse(data);
}

export async function desactivarRegraFiscal(id: string) {
  const { db } = await contexto();
  const { error } = await db.rpc("orcamentacao_desactivar_regra_fiscal", { p_id: uuid.parse(id) });
  falha(error, "deactivating tax rule");
  revalidatePath("/backoffice/orcamentacao/configuracoes");
}

export async function dadosConfiguracoesOrcamentacao() {
  const { db } = await contexto();
  const [catalogo, regras] = await Promise.all([
    db.from("orcamentacao_catalogo").select("*").order("categoria").order("nome"),
    db.from("orcamentacao_regras_fiscais").select("*").order("criado_em", { ascending: false }),
  ]);
  falha(catalogo.error, "loading catalogue");
  falha(regras.error, "loading tax settings");
  return {
    catalogo: z.array(catalogoSchema).parse(catalogo.data).map((item) => ({
      ...item,
      preco_referencia_centimos: item.preco_referencia_centimos === null ? null : Number(item.preco_referencia_centimos),
    })),
    regras: z.array(regraSchema).parse(regras.data).map((regra) => ({
      ...regra,
      percentagem: String(regra.percentagem),
      base_fixa_centimos: regra.base_fixa_centimos == null ? null : Number(regra.base_fixa_centimos),
    })),
  };
}

export async function dadosExportacaoOrcamento(id: string) {
  return dadosEditarOrcamento(id);
}

