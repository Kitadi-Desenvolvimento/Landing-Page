"use server";

import { z } from "zod";
import { createSupabaseServerClient } from "../../lib/supabase/server";
import { gerarResumo, type DadosResumo, type PendenteResumo } from "../../lib/relatorios/resumo";
import { hojeLuanda, rascunhoSchema, validarSubmissao, type Rascunho } from "../../lib/relatorios/validacao";
import { revalidatePath } from "next/cache";
import { reportDateRange, type ReportPeriod } from "../../lib/objective-periods";

async function contexto(admin = false) {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) throw new Error("Inicie sessão para aceder aos relatórios.");
  if (!["admin", "manager", "collaborator"].includes(data.user.app_metadata.role) ||
      (admin && data.user.app_metadata.role !== "admin")) {
    throw new Error("Não tem permissão para aceder a esta área.");
  }
  return { db, user: data.user };
}

function falha(error: { message: string; code?: string } | null) {
  if (!error) return;
  console.error("[relatorios]", error.code, error.message);
  if (error.code === "P0001" || error.code === "42501") throw new Error(error.message);
  throw new Error("Não foi possível concluir a operação. Confirme se as migrações dos relatórios foram aplicadas.");
}

export async function iniciarRelatorio() {
  const { db } = await contexto();
  const { data, error } = await db.rpc("relatorios_iniciar");
  falha(error);
  return z.uuid().parse(data);
}

export async function carregarRelatorio(id: string) {
  z.uuid().parse(id);
  const { db, user } = await contexto();
  const [rel, perfil, pend, top, res, abertos, bloqueios] = await Promise.all([
    db.from("relatorios").select("*").eq("id", id).single(),
    db.from("staff_profiles").select("user_id,display_name,funcao,activo"),
    db.from("relatorio_pendentes_ontem").select("*, tarefas_top3(tarefa,resultado_esperado,vezes_adiada)").eq("relatorio_id", id),
    db.from("tarefas_top3").select("*").eq("relatorio_id", id).order("posicao"),
    db.from("relatorio_resultados").select("*").eq("relatorio_id", id).order("posicao"),
    db.from("relatorio_pendentes_abertos").select("*").eq("relatorio_id", id).order("id"),
    db.from("relatorio_bloqueios").select("*").eq("relatorio_id", id).order("id"),
  ]);
  [rel, perfil, pend, top, res, abertos, bloqueios].forEach((r) => falha(r.error));
  if (!rel.data) throw new Error("Relatório não encontrado.");
  const r = rel.data;
  const p = (perfil.data ?? []).find((item) => item.user_id === r.colaborador_id);
  const podeEditar = r.estado === "submetido" && r.colaborador_id === user.id && r.data === hojeLuanda() && p?.activo === true;
  let top3Bloqueado = false;
  if (podeEditar) {
    const consulta = await db.rpc("relatorios_top3_usado", { p_id: id });
    falha(consulta.error);
    top3Bloqueado = z.boolean().parse(consulta.data);
  }
  const dados = rascunhoSchema.parse({
    pendentes: (pend.data ?? []).map((item) => ({
      id: item.id, top3Id: item.top3_id,
      tarefa: item.tarefas_top3?.tarefa ?? "",
      resultadoEsperado: item.tarefas_top3?.resultado_esperado ?? "",
      vezesAdiada: item.tarefas_top3?.vezes_adiada ?? 0,
      estado: item.estado ?? "", motivo: item.motivo ?? "", tipoCausa: item.tipo_causa ?? "",
      novaData: item.nova_data ?? "", precisaDo: item.precisa_do,
      precisaDoDetalhe: item.precisa_do_detalhe ?? "", incluirTop3: item.incluir_top3,
    })),
    resultados: (res.data ?? []).map((item) => ({ descricao: item.descricao, valor: item.valor ?? "" })),
    abertos: (abertos.data ?? []).map((item) => ({ tarefa: item.tarefa, dono: item.dono, prazo: item.prazo ?? "", proximoPasso: item.proximo_passo })),
    bloqueios: (bloqueios.data ?? []).map((item) => ({ descricao: item.descricao, urgencia: item.urgencia ?? "", mitigacao: item.mitigacao, precisaDo: item.precisa_do })),
    top3: (top.data ?? []).map((item) => ({ tarefa: item.tarefa, resultadoEsperado: item.resultado_esperado, origemId: item.origem_id ?? "" })),
    resumoTexto: r.resumo_texto,
  });
  return {
    id: r.id as string, data: r.data as string, estado: r.estado as string, versao: r.versao as number,
    nome: p?.display_name || "Colaborador", funcao: p?.funcao || "", dados,
    semaforo: r.semaforo as string | null, motivo: r.semaforo_motivo as string | null,
    podeEditar, top3Bloqueado,
  };
}

export async function guardarRascunho(id: string, versao: number, input: Rascunho) {
  z.uuid().parse(id);
  z.number().int().nonnegative().parse(versao);
  const dados = rascunhoSchema.parse(input);
  const { db } = await contexto();
  const { data, error } = await db.rpc("relatorios_guardar_rascunho", { p_id: id, p_versao: versao, p_dados: dados });
  falha(error);
  return z.number().int().parse(data);
}

export async function gerarResumoAction(id: string, input: Rascunho) {
  const relatorio = await carregarRelatorio(id);
  if (relatorio.estado !== "rascunho" && !relatorio.podeEditar) throw new Error("Não tem permissão para editar este relatório.");
  const validacao = validarSubmissao(input, hojeLuanda(), relatorio.top3Bloqueado);
  if (!validacao.ok) throw new Error(validacao.erro);
  const d = validacao.dados;
  const pendentes: PendenteResumo[] = d.pendentes.map((p) => {
    if (p.estado === "feito") return { tarefa: p.tarefa, estado: "feito", vezesAdiada: p.vezesAdiada };
    if ((p.estado !== "parcial" && p.estado !== "nao_feito") || !p.tipoCausa || p.precisaDo === null) {
      throw new Error("Preencha todos os pendentes.");
    }
    return { ...p, estado: p.estado, tipoCausa: p.tipoCausa, precisaDo: p.precisaDo };
  });
  const bloqueios: DadosResumo["bloqueios"] = d.bloqueios.map((b) => {
    if (!b.urgencia || b.precisaDo === null) throw new Error("Preencha todos os bloqueios.");
    return { ...b, urgencia: b.urgencia, precisaDo: b.precisaDo };
  });
  return gerarResumo({
    data: relatorio.data, nome: relatorio.nome, funcao: relatorio.funcao,
    pendentesOntem: pendentes, resultados: d.resultados, pendentesAbertos: d.abertos,
    bloqueios, top3: d.top3,
  });
}

export async function submeterRelatorio(id: string, versao: number, input: Rascunho) {
  const validacao = validarSubmissao(input, hojeLuanda());
  if (!validacao.ok) throw new Error(validacao.erro);
  if (!validacao.dados.resumoTexto.trim()) throw new Error("Gere e reveja o resumo antes de submeter.");
  const { db } = await contexto();
  const { error } = await db.rpc("relatorios_submeter_versao", { p_id: z.uuid().parse(id), p_versao: z.number().int().nonnegative().parse(versao), p_resumo: validacao.dados.resumoTexto });
  falha(error);
  revalidatePath("/backoffice/relatorios");
}

export async function actualizarRelatorioSubmetido(id: string, versao: number, input: Rascunho) {
  const relatorio = await carregarRelatorio(id);
  if (!relatorio.podeEditar) throw new Error("Não tem permissão para editar este relatório.");
  const validacao = validarSubmissao(input, hojeLuanda(), relatorio.top3Bloqueado);
  if (!validacao.ok) throw new Error(validacao.erro);
  if (!validacao.dados.resumoTexto.trim()) throw new Error("Gere e reveja o resumo antes de guardar.");
  const { db } = await contexto();
  const { error } = await db.rpc("relatorios_actualizar_submetido", {
    p_id: z.uuid().parse(id), p_versao: z.number().int().nonnegative().parse(versao), p_dados: validacao.dados,
  });
  falha(error);
  revalidatePath("/backoffice/relatorios", "layout");
}

export async function listarMeus() {
  const { db, user } = await contexto();
  const { data, error } = await db.from("relatorios").select("id,data,estado,semaforo,submetido_em").eq("colaborador_id", user.id).order("data", { ascending: false });
  falha(error);
  return data ?? [];
}

export async function listarHoje(data: string) {
  z.iso.date().parse(data);
  const { db } = await contexto(true);
  const [equipa, relatorios] = await Promise.all([
    db.rpc("relatorios_equipa"),
    db.from("relatorios").select("id,colaborador_id,estado,semaforo,submetido_em").eq("data", data),
  ]);
  falha(equipa.error); falha(relatorios.error);
  const pessoas = z.array(z.object({ user_id: z.uuid(), nome: z.string(), funcao: z.string(), activo: z.boolean() })).parse(equipa.data);
  const lista = z.array(z.object({
    id: z.uuid(), colaborador_id: z.uuid(), estado: z.string(), semaforo: z.string().nullable(), submetido_em: z.string().nullable(),
  })).parse(relatorios.data);
  return pessoas.filter((p) => p.activo).map((p) => ({
    ...p, relatorio: lista.find((r) => r.colaborador_id === p.user_id) ?? null,
  }));
}

export async function listarPendentes() {
  const { db } = await contexto(true);
  const { data, error } = await db.from("pendentes_em_aberto").select("*").order("vezes_adiada", { ascending: false }).order("nova_data", { ascending: true });
  falha(error);
  return z.array(z.object({
    top3_id: z.uuid(), colaborador_id: z.uuid(), colaborador: z.string(), tarefa: z.string(),
    estado_final: z.enum(["parcial", "nao_feito"]), motivo: z.string().nullable(),
    tipo_causa: z.string().nullable(), nova_data: z.string().nullable(),
    vezes_adiada: z.number(), precisa_do: z.boolean().nullable(), precisa_do_detalhe: z.string().nullable(),
  })).parse(data);
}

export async function obterDashboard(periodo: ReportPeriod, data: string) {
  const range = reportDateRange(z.enum(["day", "week", "month"]).parse(periodo), data);
  if (!range) throw new Error("Indique uma data válida.");
  const { db } = await contexto(true);
  const pageSize = 1000;
  async function paginas<T>(
    schema: z.ZodType<T>,
    fetch: (from: number, to: number) => PromiseLike<{ data: unknown; count: number | null; error: { message: string; code?: string } | null }>,
  ): Promise<T[]> {
    const todos: T[] = [];
    for (let from = 0; ;) {
      const { data: pagina, error, count } = await fetch(from, from + pageSize - 1);
      falha(error);
      const valores = z.array(schema).parse(pagina);
      todos.push(...valores);
      if (count === null) throw new Error("Não foi possível verificar o número de registos.");
      if (todos.length >= count) return todos;
      if (!valores.length) throw new Error("Não foi possível carregar todos os registos do período.");
      from += valores.length;
    }
  }
  const relatorioLigado = z.object({ id: z.uuid(), colaborador_id: z.uuid(), data: z.iso.date() });
  const [relatorios, avaliacoes, pendentes, resultados, compromissos, bloqueios, abertos, perfis, equipa] = await Promise.all([
    paginas(z.object({
      id: z.uuid(), colaborador_id: z.uuid(), data: z.iso.date(),
      estado: z.enum(["rascunho", "submetido"]), semaforo: z.enum(["verde", "amarelo", "vermelho"]).nullable(),
      semaforo_motivo: z.string().nullable(), submetido_em: z.string().nullable(),
    }), (from, to) => db.from("relatorios").select("id,colaborador_id,data,estado,semaforo,semaforo_motivo,submetido_em", { count: "exact" })
      .gte("data", range.fromDate).lt("data", range.toDate).order("data", { ascending: false }).order("id").range(from, to)),
    paginas(z.object({
      id: z.uuid(), estado: z.enum(["feito", "parcial", "nao_feito"]).nullable(),
      motivo: z.string().nullable(), nova_data: z.string().nullable(),
      tarefas_top3: z.object({ tarefa: z.string() }),
      relatorios: relatorioLigado,
    }),
      (from, to) => db.from("relatorio_pendentes_ontem")
        .select("id,estado,motivo,nova_data,tarefas_top3!inner(tarefa),relatorios!inner(id,colaborador_id,data,estado)", { count: "exact" })
        .eq("relatorios.estado", "submetido").gte("relatorios.data", range.fromDate).lt("relatorios.data", range.toDate)
        .order("id").range(from, to)),
    paginas(z.object({
      top3_id: z.uuid(), colaborador_id: z.uuid(), colaborador: z.string(), tarefa: z.string(),
      estado_final: z.enum(["parcial", "nao_feito"]), motivo: z.string().nullable(), nova_data: z.string().nullable(),
      vezes_adiada: z.number(), precisa_do: z.boolean().nullable(), data_relatorio: z.iso.date(),
    }), (from, to) => db.from("pendentes_em_aberto")
      .select("top3_id,colaborador_id,colaborador,tarefa,estado_final,motivo,nova_data,vezes_adiada,precisa_do,data_relatorio", { count: "exact" })
      .gte("data_relatorio", range.fromDate).lt("data_relatorio", range.toDate)
      .order("vezes_adiada", { ascending: false }).order("top3_id").range(from, to)),
    paginas(z.object({ id: z.uuid(), descricao: z.string(), valor: z.string().nullable(), relatorios: relatorioLigado }),
      (from, to) => db.from("relatorio_resultados").select("id,descricao,valor,relatorios!inner(id,colaborador_id,data,estado)", { count: "exact" })
        .eq("relatorios.estado", "submetido").gte("relatorios.data", range.fromDate).lt("relatorios.data", range.toDate).order("id").range(from, to)),
    paginas(z.object({ id: z.uuid(), tarefa: z.string(), resultado_esperado: z.string(), relatorios: relatorioLigado }),
      (from, to) => db.from("tarefas_top3").select("id,tarefa,resultado_esperado,relatorios!inner(id,colaborador_id,data,estado)", { count: "exact" })
        .eq("relatorios.estado", "submetido").gte("relatorios.data", range.fromDate).lt("relatorios.data", range.toDate).order("id").range(from, to)),
    paginas(z.object({ id: z.uuid(), descricao: z.string(), urgencia: z.enum(["baixa", "media", "alta"]).nullable(), mitigacao: z.string(), precisa_do: z.boolean().nullable(), relatorios: relatorioLigado }),
      (from, to) => db.from("relatorio_bloqueios").select("id,descricao,urgencia,mitigacao,precisa_do,relatorios!inner(id,colaborador_id,data,estado)", { count: "exact" })
        .eq("relatorios.estado", "submetido").gte("relatorios.data", range.fromDate).lt("relatorios.data", range.toDate).order("id").range(from, to)),
    paginas(z.object({ id: z.uuid(), tarefa: z.string(), dono: z.string(), prazo: z.string().nullable(), proximo_passo: z.string(), relatorios: relatorioLigado }),
      (from, to) => db.from("relatorio_pendentes_abertos").select("id,tarefa,dono,prazo,proximo_passo,relatorios!inner(id,colaborador_id,data,estado)", { count: "exact" })
        .eq("relatorios.estado", "submetido").gte("relatorios.data", range.fromDate).lt("relatorios.data", range.toDate).order("id").range(from, to)),
    paginas(z.object({ user_id: z.uuid(), display_name: z.string(), funcao: z.string() }),
      (from, to) => db.from("staff_profiles").select("user_id,display_name,funcao", { count: "exact" }).order("user_id").range(from, to)),
    paginas(z.object({ user_id: z.uuid(), activo: z.boolean() }),
      (from, to) => db.rpc("relatorios_equipa", {}, { count: "exact" }).order("user_id").range(from, to)),
  ]);
  return { range, relatorios, avaliacoes, pendentes, resultados, compromissos, bloqueios, abertos, perfis, activos: equipa.filter((p) => p.activo).map((p) => p.user_id) };
}

export async function encerrarPendente(id: string) {
  const { db } = await contexto(true);
  const { error } = await db.rpc("relatorios_encerrar_pendente", { p_top3_id: z.uuid().parse(id) });
  falha(error);
  revalidatePath("/backoffice/relatorios/pendentes");
}

export async function obterEquipaRelatorios() {
  const { db } = await contexto(true);
  const { data, error } = await db.rpc("relatorios_equipa");
  falha(error);
  return z.array(z.object({ user_id: z.uuid(), funcao: z.string(), activo: z.boolean() })).parse(data);
}

export async function actualizarPerfilRelatorios(id: string, funcao: string, activo: boolean) {
  const { db } = await contexto(true);
  const { error } = await db.rpc("relatorios_actualizar_perfil", {
    p_user_id: z.uuid().parse(id), p_funcao: z.string().trim().max(120).parse(funcao), p_activo: z.boolean().parse(activo),
  });
  falha(error);
}
