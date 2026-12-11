"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "../../lib/supabase/server";
import { createSupabaseAdminClient } from "../../lib/supabase/admin";
import { validarDip } from "../../lib/projectos/dip";
import { criarPdfDip, criarPdfLicoes } from "../../lib/projectos/pdf";
import { rascunhoDipSchema } from "../../lib/projectos/rascunho";
import { licoesSchema } from "../../lib/projectos/licoes";

async function contexto() {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) throw new Error("Inicie sessão para aceder aos projectos.");
  if (!["admin", "manager", "collaborator"].includes(data.user.app_metadata.role)) {
    throw new Error("Não tem permissão para aceder aos projectos.");
  }
  return { db, user: data.user };
}

function falha(error: { message: string; code?: string } | null) {
  if (!error) return;
  console.error("[projectos]", error.code, error.message);
  if (error.code === "P0001" || error.code === "42501") throw new Error(error.message);
  throw new Error("Não foi possível concluir a operação. Confirme se a migração de projectos foi aplicada.");
}

const pessoaSchema = z.object({ id: z.uuid(), nome: z.string(), papel: z.string() });
const clienteSchema = z.object({ id: z.uuid(), nome: z.string() });
const projectoSchema = z.object({
  id: z.uuid(), codigo: z.string(), cliente_id: z.uuid(), gestor_id: z.uuid(), patrocinador_id: z.uuid(),
  estado: z.enum(["rascunho", "aprovado", "em_execucao", "concluido"]), rascunho: z.record(z.string(), z.unknown()),
  revisao: z.number().int().nonnegative(), em_edicao: z.boolean(), motivo_alteracao: z.string().nullable(),
  iniciado_em: z.string().nullable(), concluido_em: z.string().nullable(),
});
const documentoSchema = z.object({
  id: z.uuid(), tipo: z.enum(["dip", "licoes"]), versao: z.number().int().positive(), dip_versao: z.number().int().positive(),
  sha256: z.string(), codigo_verificacao: z.uuid(), aprovado_por: z.uuid(), aprovado_em: z.string(), motivo: z.string().nullable(),
});
const marcoSchema = z.object({
  id: z.uuid(), descricao: z.string(), responsavel_id: z.uuid(), data_planeada: z.string(),
  estado: z.enum(["por_iniciar", "em_curso", "concluido", "atrasado"]), data_real: z.string().nullable(), activo: z.boolean(),
});

export async function referenciasProjectos() {
  const { db } = await contexto();
  const [clientes, pessoas] = await Promise.all([db.rpc("projecto_clientes"), db.rpc("projecto_pessoas", { p_projecto: null })]);
  falha(clientes.error); falha(pessoas.error);
  return { clientes: z.array(clienteSchema).parse(clientes.data), pessoas: z.array(pessoaSchema).parse(pessoas.data) };
}

export async function listarProjectos() {
  const { db, user } = await contexto();
  const { data, error } = await db.from("projectos")
    .select("id,codigo,cliente_id,gestor_id,patrocinador_id,estado,rascunho,revisao,em_edicao,motivo_alteracao,iniciado_em,concluido_em")
    .order("criado_em", { ascending: false });
  falha(error);
  return { projectos: z.array(projectoSchema).parse(data), userId: user.id, role: user.app_metadata.role as string };
}

export async function criarProjecto(cliente: string, gestor: string, patrocinador: string) {
  const { db } = await contexto();
  const { data, error } = await db.rpc("projecto_criar", {
    p_cliente: z.uuid().parse(cliente), p_gestor: z.uuid().parse(gestor), p_patrocinador: z.uuid().parse(patrocinador),
  });
  falha(error);
  revalidatePath("/backoffice/projectos");
  return z.uuid().parse(data);
}

export async function carregarProjecto(id: string) {
  z.uuid().parse(id);
  const { db, user } = await contexto();
  const projecto = await db.from("projectos").select("id,codigo,cliente_id,gestor_id,patrocinador_id,estado,rascunho,revisao,em_edicao,motivo_alteracao,iniciado_em,concluido_em").eq("id", id).single();
  falha(projecto.error);
  const lido = projectoSchema.parse(projecto.data);
  const [documentos, marcos, entregaveis, riscos, resultados, licoes, despesas, eventos, pessoas, cliente] = await Promise.all([
    db.from("projecto_documentos").select("id,tipo,versao,dip_versao,sha256,codigo_verificacao,aprovado_por,aprovado_em,motivo").eq("projecto_id", id).order("versao", { ascending: false }),
    db.from("projecto_marcos").select("id,descricao,responsavel_id,data_planeada,estado,data_real,activo").eq("projecto_id", id).order("data_planeada"),
    db.from("projecto_entregaveis").select("id,descricao,responsavel_id,data_planeada,estado,data_real,activo").eq("projecto_id", id).order("data_planeada"),
    db.from("projecto_riscos").select("id,descricao,mitigacao,responsavel_id,estado,origem,activo").eq("projecto_id", id).order("descricao"),
    db.from("projecto_resultados").select("id,descricao,indicador,meta,unidade,realizado,activo").eq("projecto_id", id).order("descricao"),
    db.from("projecto_licoes").select("dados").eq("projecto_id", id).maybeSingle(),
    db.from("projecto_despesas").select("id,categoria,valor_centimos,data,nota,criado_por,criado_em").eq("projecto_id", id).order("data", { ascending: false }),
    db.from("projecto_eventos").select("id,actor_id,tipo,detalhes,criado_em").eq("projecto_id", id).order("id", { ascending: false }),
    db.rpc("projecto_pessoas", { p_projecto: id }),
    db.rpc("projecto_cliente_nome", { p_projecto: id }),
  ]);
  [documentos, marcos, entregaveis, riscos, resultados, licoes, despesas, eventos, pessoas, cliente].forEach((result) => falha(result.error));
  const actual = await db.from("projectos").select("revisao").eq("id", id).single();
  falha(actual.error);
  if (z.object({ revisao: z.number() }).parse(actual.data).revisao !== lido.revisao) throw new Error("O projecto foi alterado. Actualize a página.");
  return {
    projecto: lido,
    documentos: z.array(documentoSchema).parse(documentos.data),
    marcos: z.array(marcoSchema).parse(marcos.data),
    entregaveis: z.array(marcoSchema).parse(entregaveis.data),
    riscos: z.array(z.object({ id: z.uuid(), descricao: z.string(), mitigacao: z.string(), responsavel_id: z.uuid(), estado: z.enum(["aberto", "mitigado", "concretizado"]), origem: z.enum(["dip", "execucao"]), activo: z.boolean() })).parse(riscos.data),
    resultados: z.array(z.object({ id: z.uuid(), descricao: z.string(), indicador: z.string(), meta: z.number(), unidade: z.string(), realizado: z.number().nullable(), activo: z.boolean() })).parse(resultados.data),
    licoes: licoes.data ? z.object({ dados: z.record(z.string(), z.unknown()) }).parse(licoes.data).dados : null,
    despesas: z.array(z.object({ id: z.uuid(), categoria: z.string(), valor_centimos: z.number().int().safe().nonnegative(), data: z.string(), nota: z.string(), criado_por: z.uuid(), criado_em: z.string() })).parse(despesas.data),
    eventos: z.array(z.object({ id: z.number(), actor_id: z.uuid(), tipo: z.string(), detalhes: z.record(z.string(), z.unknown()), criado_em: z.string() })).parse(eventos.data),
    pessoas: z.array(pessoaSchema).parse(pessoas.data),
    cliente: z.string().parse(cliente.data),
    userId: user.id,
    role: z.enum(["admin", "manager", "collaborator"]).parse(user.app_metadata.role),
  };
}

export async function guardarProjecto(id: string, revisao: number, dados: unknown) {
  const { db } = await contexto();
  const rascunho = rascunhoDipSchema.parse(dados);
  const { data, error } = await db.rpc("projecto_guardar", { p_id: z.uuid().parse(id), p_revisao: z.number().int().nonnegative().parse(revisao), p_dados: rascunho });
  falha(error);
  revalidatePath(`/backoffice/projectos/${id}`);
  return z.number().int().parse(data);
}

export async function aprovarDip(id: string) {
  const dados = await carregarProjecto(id);
  const { projecto, documentos, pessoas, cliente, userId, role } = dados;
  if (role !== "admin" && projecto.patrocinador_id !== userId) throw new Error("Só a pessoa indicada para aprovar ou um administrador pode aprovar o documento.");
  if (!projecto.em_edicao || projecto.estado === "concluido") throw new Error("Não existe um rascunho para aprovar.");
  const resultado = validarDip(projecto.rascunho);
  if (!resultado.valido) throw new Error("Ainda faltam respostas ou alguns dados precisam de correcção. Volte ao formulário e reveja as indicações.");
  const versao = Math.max(0, ...documentos.filter((d) => d.tipo === "dip").map((d) => d.versao)) + 1;
  const aprovadoEm = new Date().toISOString();
  const verificacao = randomUUID();
  const nomes = Object.fromEntries(pessoas.map((pessoa) => [pessoa.id, pessoa.nome]));
  const aprovadoPor = nomes[userId];
  if (!aprovadoPor) throw new Error("Não foi possível identificar o aprovador.");
  const pdf = await criarPdfDip({
    dip: resultado.dados,
    documento: { codigo: projecto.codigo, versao, codigoVerificacao: verificacao, cliente, nomes, aprovadoPor, aprovadoEm },
  });
  const admin = createSupabaseAdminClient();
  const { error } = await admin.rpc("projecto_aprovar_dip", {
    p_projecto: projecto.id, p_revisao: projecto.revisao, p_actor: userId,
    p_pdf: Buffer.from(pdf).toString("base64"), p_verificacao: verificacao, p_aprovado_em: aprovadoEm,
  });
  falha(error);
  revalidatePath(`/backoffice/projectos/${id}`);
}

export async function novaVersao(id: string, motivo: string) {
  const { db } = await contexto();
  const { error } = await db.rpc("projecto_nova_versao", { p_id: z.uuid().parse(id), p_motivo: z.string().trim().min(1).max(2000).parse(motivo) });
  falha(error); revalidatePath(`/backoffice/projectos/${id}`);
}

export async function iniciarExecucao(id: string) {
  const { db } = await contexto();
  const { error } = await db.rpc("projecto_iniciar_execucao", { p_id: z.uuid().parse(id) });
  falha(error); revalidatePath(`/backoffice/projectos/${id}`);
}

export async function actualizarMarco(id: string, marco: string, estado: string, dataReal: string, nota: string) {
  const { db } = await contexto();
  const { error } = await db.rpc("projecto_actualizar_marco", {
    p_projecto: z.uuid().parse(id), p_marco: z.uuid().parse(marco),
    p_estado: z.enum(["por_iniciar", "em_curso", "concluido", "atrasado"]).parse(estado),
    p_data: dataReal ? z.iso.date().parse(dataReal) : null, p_nota: z.string().trim().min(1).max(2000).parse(nota),
  });
  falha(error); revalidatePath(`/backoffice/projectos/${id}`);
}

export async function actualizarEntregavel(id: string, entregavel: string, estado: string, dataReal: string, nota: string) {
  const { db } = await contexto();
  const { error } = await db.rpc("projecto_actualizar_entregavel", {
    p_projecto: z.uuid().parse(id), p_id: z.uuid().parse(entregavel),
    p_estado: z.enum(["por_iniciar", "em_curso", "concluido", "atrasado"]).parse(estado),
    p_data: dataReal ? z.iso.date().parse(dataReal) : null, p_nota: z.string().trim().min(1).max(2000).parse(nota),
  });
  falha(error); revalidatePath(`/backoffice/projectos/${id}`);
}

export async function actualizarRisco(id: string, risco: string, estado: string, nota: string) {
  const { db } = await contexto();
  const { error } = await db.rpc("projecto_actualizar_risco", {
    p_projecto: z.uuid().parse(id), p_id: z.uuid().parse(risco),
    p_estado: z.enum(["aberto", "mitigado", "concretizado"]).parse(estado),
    p_nota: z.string().trim().min(1).max(2000).parse(nota),
  });
  falha(error); revalidatePath(`/backoffice/projectos/${id}`);
}

export async function registarRisco(id: string, descricao: string, mitigacao: string, responsavel: string) {
  const { db } = await contexto();
  const { error } = await db.rpc("projecto_registar_risco", {
    p_projecto: z.uuid().parse(id), p_descricao: z.string().trim().min(1).max(300).parse(descricao),
    p_mitigacao: z.string().trim().min(1).max(10000).parse(mitigacao), p_responsavel: z.uuid().parse(responsavel),
  });
  falha(error); revalidatePath(`/backoffice/projectos/${id}`);
}

export async function registarResultado(id: string, objectivo: string, valor: number, nota: string) {
  const { db } = await contexto();
  const { error } = await db.rpc("projecto_registar_resultado", {
    p_projecto: z.uuid().parse(id), p_id: z.uuid().parse(objectivo),
    p_valor: z.number().finite().min(-1e15).max(1e15).parse(valor), p_nota: z.string().trim().min(1).max(2000).parse(nota),
  });
  falha(error); revalidatePath(`/backoffice/projectos/${id}`);
}

export async function guardarLicoes(id: string, revisao: number, input: unknown) {
  const { db } = await contexto();
  const dados = z.object({
    etapaWizard: z.number().int().min(0).max(3).optional(),
    ambitoRealizado: z.string().max(10000), desvioAmbito: z.string().max(10000),
    correuBem: z.string().max(10000), correuMal: z.string().max(10000), causas: z.string().max(10000),
    mitigacaoRiscos: z.string().max(10000), recomendacoes: z.array(z.object({ accao: z.string().max(10000), responsavelId: z.string().max(100) })).max(100),
    avaliacaoEquipa: z.string().max(10000), avaliacaoCliente: z.string().max(10000),
  }).parse(input);
  const { data, error } = await db.rpc("projecto_guardar_licoes", {
    p_projecto: z.uuid().parse(id), p_revisao: z.number().int().nonnegative().parse(revisao), p_dados: dados,
  });
  falha(error); revalidatePath(`/backoffice/projectos/${id}`);
  return z.number().int().parse(data);
}

export async function concluirProjecto(id: string) {
  const { db } = await contexto();
  const dados = await carregarProjecto(id);
  const { projecto, documentos, pessoas, cliente, userId, role } = dados;
  if (role !== "admin" && projecto.patrocinador_id !== userId) throw new Error("Só a pessoa indicada para aprovar ou um administrador pode encerrar o projecto.");
  if (projecto.estado !== "em_execucao" || projecto.em_edicao) throw new Error("O projecto deve estar em execução e sem uma versão pendente.");
  const licoes = licoesSchema.parse(dados.licoes);
  const ultimo = documentos.filter((d) => d.tipo === "dip").sort((a, b) => b.versao - a.versao)[0];
  if (!ultimo) throw new Error("O documento de início do projecto ainda não foi aprovado.");
  const { data: snapshot, error } = await db.from("projecto_documentos").select("dados").eq("id", ultimo.id).single();
  falha(error);
  const dip = validarDip(z.object({ dados: z.unknown() }).parse(snapshot).dados);
  if (!dip.valido) throw new Error("Não foi possível validar o documento de início arquivado.");
  const gastoCentimos = dados.despesas.reduce((total, item) => total + item.valor_centimos, 0);
  if (!Number.isSafeInteger(gastoCentimos)) throw new Error("O total das despesas excede o limite permitido.");
  const aprovadoEm = new Date().toISOString();
  const fimReal = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Luanda", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(aprovadoEm));
  const execucao = {
    fimReal, gastoCentimos, entregaveis: dados.entregaveis.filter((item) => item.activo),
    resultados: dados.resultados.filter((item) => item.activo),
    riscos: dados.riscos.filter((item) => item.activo || item.estado === "concretizado"),
  };
  const nomes = Object.fromEntries(pessoas.map((pessoa) => [pessoa.id, pessoa.nome]));
  const aprovadoPor = nomes[userId];
  if (!aprovadoPor) throw new Error("Não foi possível identificar o aprovador.");
  const verificacao = randomUUID();
  const pdf = await criarPdfLicoes({
    dip: dip.dados, licoes, execucao,
    documento: { codigo: projecto.codigo, versao: ultimo.versao, codigoVerificacao: verificacao, cliente, nomes, aprovadoPor, aprovadoEm },
  });
  const admin = createSupabaseAdminClient();
  const resultado = await admin.rpc("projecto_concluir", {
    p_projecto: projecto.id, p_revisao: projecto.revisao, p_actor: userId, p_dip_versao: ultimo.versao,
    p_dados: { licoes: dados.licoes, execucao, dip: dip.dados }, p_pdf: Buffer.from(pdf).toString("base64"),
    p_verificacao: verificacao, p_aprovado_em: aprovadoEm,
  });
  falha(resultado.error);
  revalidatePath("/backoffice/projectos");
  revalidatePath(`/backoffice/projectos/${id}`);
}

export async function registarDespesa(id: string, categoria: string, centimos: number, data: string, nota: string) {
  const { db } = await contexto();
  const { error } = await db.rpc("projecto_registar_despesa", {
    p_projecto: z.uuid().parse(id), p_categoria: z.string().trim().min(1).max(300).parse(categoria),
    p_centimos: z.number().int().safe().nonnegative().parse(centimos), p_data: z.iso.date().parse(data),
    p_nota: z.string().trim().min(1).max(2000).parse(nota),
  });
  falha(error); revalidatePath(`/backoffice/projectos/${id}`);
}
