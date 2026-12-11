"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { calcularAvanco } from "../../lib/projectos/calculos";
import { validarDip } from "../../lib/projectos/dip";
import { secoesDip } from "../../lib/projectos/conteudo";
import { formatKzInput, parseKzMinorUnits } from "../../lib/money";
import { actualizarEntregavel, actualizarMarco, actualizarRisco, aprovarDip, iniciarExecucao, novaVersao, registarDespesa, registarResultado, registarRisco, type carregarProjecto } from "./actions";
import Editor from "./editor";
import LicoesForm from "./licoes-form";

type Dados = Awaited<ReturnType<typeof carregarProjecto>>;
type Tab = "visao" | "dip" | "execucao" | "licoes" | "documentos" | "historico";
const botao = "rounded-full border border-[#e9e3e0] px-4 py-2 text-[11px] font-semibold text-[#762838] hover:bg-[#faf6f4] disabled:opacity-50";
const campo = "mt-1 block min-h-10 w-full rounded-xl border border-[#e9e3e0] bg-white px-3 text-[12px]";
const estados = { rascunho: "Rascunho", aprovado: "Aprovado", em_execucao: "Em execução", concluido: "Concluído" };
const estadosMarco = { por_iniciar: "Por iniciar", em_curso: "Em curso", concluido: "Concluído", atrasado: "Atrasado" };

function ActualizarMarco({ marco, projecto, ocupado, executar, tipo = "marco" }: { marco: Dados["marcos"][number]; projecto: string; ocupado: boolean; executar: (acao: () => Promise<void>) => void; tipo?: "marco" | "entregavel" }) {
  const [estado, setEstado] = useState(marco.estado);
  const [data, setData] = useState(marco.data_real ?? "");
  const [nota, setNota] = useState("");
  return <div className="mt-3 grid gap-2 rounded-xl bg-[#faf8f7] p-3 md:grid-cols-[1fr_1fr_2fr_auto]">
    <label className="text-[11px] font-semibold">Estado<select className={campo} value={estado} onChange={(e) => {
      const v = e.target.value;
      if (v === "por_iniciar" || v === "em_curso" || v === "concluido" || v === "atrasado") setEstado(v);
    }}>{Object.entries(estadosMarco).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
    <label className="text-[11px] font-semibold">Data real<input className={campo} type="date" disabled={estado !== "concluido"} value={estado === "concluido" ? data : ""} onChange={(e) => setData(e.target.value)} /></label>
    <label className="text-[11px] font-semibold">Nota<input className={campo} value={nota} onChange={(e) => setNota(e.target.value)} /></label>
    <button className={`${botao} self-end`} type="button" disabled={ocupado || !nota.trim() || (estado === "concluido" && !data)} onClick={() => executar(async () => { const acao = tipo === "marco" ? actualizarMarco : actualizarEntregavel; await acao(projecto, marco.id, estado, estado === "concluido" ? data : "", nota); setNota(""); })}>Actualizar</button>
  </div>;
}

function ActualizarRisco({ risco, projecto, ocupado, executar }: { risco: Dados["riscos"][number]; projecto: string; ocupado: boolean; executar: (acao: () => Promise<void>) => void }) {
  const [estado, setEstado] = useState(risco.estado);
  const [nota, setNota] = useState("");
  return <div className="mt-3 flex flex-wrap items-end gap-3 rounded-xl bg-[#faf8f7] p-3">
    <label className="text-[11px] font-semibold">Estado<select className={campo} value={estado} onChange={(e) => {
      const v = e.target.value;
      if (v === "aberto" || v === "mitigado" || v === "concretizado") setEstado(v);
    }}><option value="aberto">Aberto</option><option value="mitigado">Mitigado</option><option value="concretizado">Concretizado</option></select></label>
    <label className="min-w-40 flex-1 text-[11px] font-semibold">Nota<input className={campo} value={nota} onChange={(e) => setNota(e.target.value)} /></label>
    <button className={botao} type="button" disabled={ocupado || !nota.trim()} onClick={() => executar(async () => { await actualizarRisco(projecto, risco.id, estado, nota); setNota(""); })}>Actualizar</button>
  </div>;
}

function Resultado({ resultado, projecto, podeEditar, ocupado, executar }: { resultado: Dados["resultados"][number]; projecto: string; podeEditar: boolean; ocupado: boolean; executar: (acao: () => Promise<void>) => void }) {
  const [valor, setValor] = useState(resultado.realizado === null ? "" : String(resultado.realizado).replace(".", ","));
  const [nota, setNota] = useState("");
  return <article className="border-t border-[#f1edeb] py-4">
    <p className="text-[13px] font-semibold">{resultado.descricao}</p>
    <p className="mt-1 text-[11px] text-[#817773]">{resultado.indicador} · Meta: {resultado.meta} {resultado.unidade} · Realizado: {resultado.realizado === null ? "Por registar" : `${resultado.realizado} ${resultado.unidade}`}</p>
    {podeEditar ? <div className="mt-3 flex flex-wrap items-end gap-3 rounded-xl bg-[#faf8f7] p-3">
      <label className="text-[11px] font-semibold">Valor realizado<input className={campo} value={valor} onChange={(e) => setValor(e.target.value)} /></label>
      <label className="min-w-40 flex-1 text-[11px] font-semibold">Nota<input className={campo} value={nota} onChange={(e) => setNota(e.target.value)} /></label>
      <button className={botao} disabled={ocupado || !valor.trim() || !nota.trim()} onClick={() => executar(async () => {
        if (!/^-?\d+(?:[.,]\d+)?$/.test(valor.trim())) throw new Error("Indique um resultado numérico válido.");
        await registarResultado(projecto, resultado.id, Number(valor.replace(",", ".")), nota); setNota("");
      })} type="button">Registar</button>
    </div> : null}
  </article>;
}

export default function ProjectoDetalhe({ dados }: { dados: Dados }) {
  const { projecto, pessoas, userId, role } = dados;
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(() => projecto.em_edicao && (role === "admin" || projecto.gestor_id === userId) ? "dip" : "visao");
  const [editorAberto, setEditorAberto] = useState(() => projecto.em_edicao && (role === "admin" || projecto.gestor_id === userId));
  const [ocupado, iniciar] = useTransition();
  const [erro, setErro] = useState("");
  const [motivo, setMotivo] = useState("");
  const [categoria, setCategoria] = useState("");
  const [valor, setValor] = useState("");
  const [data, setData] = useState("");
  const [nota, setNota] = useState("");
  const [riscoNome, setRiscoNome] = useState("");
  const [riscoMitigacao, setRiscoMitigacao] = useState("");
  const [riscoResponsavel, setRiscoResponsavel] = useState("");
  const gestor = role === "admin" || projecto.gestor_id === userId;
  const aprovador = role === "admin" || projecto.patrocinador_id === userId;
  const nomes = Object.fromEntries(pessoas.map((p) => [p.id, p.nome]));
  const activos = dados.marcos.filter((m) => m.activo);
  const avanco = calcularAvanco(activos.map((m) => m.estado));
  const despesa = dados.despesas.reduce((sum, item) => sum + item.valor_centimos, 0);
  const despesaSegura = Number.isSafeInteger(despesa);
  const validacao = validarDip(projecto.rascunho);
  const identificacao = validacao.valido ? validacao.dados.identificacao.nome : projecto.codigo;
  const versaoSeguinte = Math.max(0, ...dados.documentos.filter((d) => d.tipo === "dip").map((d) => d.versao)) + 1;
  const idsNecessarios = validacao.valido ? [
    validacao.dados.identificacao.gestorId, validacao.dados.identificacao.patrocinadorId,
    ...validacao.dados.equipa.map((m) => m.userId),
  ] : [];
  const nomesCompletos = idsNecessarios.every((id) => Boolean(nomes[id]?.trim()));
  const preview = validacao.valido && nomesCompletos ? secoesDip(validacao.dados, {
    codigo: projecto.codigo, versao: versaoSeguinte, codigoVerificacao: "Pré-visualização",
    cliente: dados.cliente, nomes, aprovadoPor: "Pré-visualização", aprovadoEm: new Date().toISOString(),
  }).filter((secao) => secao.titulo !== "Aprovação") : null;
  function executar(acao: () => Promise<void>) {
    setErro("");
    iniciar(async () => {
      try { await acao(); router.refresh(); }
      catch (error) { setErro(error instanceof Error ? error.message : "Não foi possível concluir a operação."); }
    });
  }
  return <section className="min-w-0">
    <Link href="/backoffice/projectos" className="text-[11px] font-bold !text-[#8a5b38]">← Todos os projectos</Link>
    <div className="mt-3 rounded-[24px] bg-[#510f1d] px-6 py-7 text-white sm:px-8">
      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#e2bd72]">{projecto.codigo} · {estados[projecto.estado]}</p>
      <h2 className="mt-2 text-[28px] font-bold">{identificacao}</h2>
      <p className="mt-2 text-[12px] text-white/80">{dados.cliente} · Gestor: {nomes[projecto.gestor_id] || "Nome não disponível"}</p>
    </div>
    <nav aria-label="Secções do projecto" className="my-5 overflow-x-auto"><div className="inline-flex min-w-max rounded-full border border-[#e9e3df] bg-white p-1">
      {([["visao", "Visão geral"], ["dip", "Documento do projecto"], ["execucao", "Execução"], ["licoes", "Encerrar projecto"], ["documentos", "Documentos"], ["historico", "Histórico"]] as const).map(([id, label]) => <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)} className={`rounded-full px-5 py-2 text-[11px] font-semibold ${tab === id ? "bg-[#510f1d] text-white" : "text-[#716a69] hover:bg-[#f7f3f0]"}`}>{label}</button>)}
    </div></nav>
    {erro ? <p role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-[12px] text-red-800">{erro}</p> : null}
    {tab === "visao" ? <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[20px] border border-[#eee9e6] bg-white p-5"><p className="text-[12px] text-[#756d69]">Avanço das etapas</p><p className="mt-3 text-[28px] font-bold">{avanco === null ? "—" : `${Math.round(avanco)}%`}</p></div>
        <div className="rounded-[20px] border border-[#eee9e6] bg-white p-5"><p className="text-[12px] text-[#756d69]">Orçamento gasto</p><p className="mt-3 text-[25px] font-bold">{despesaSegura ? `${formatKzInput(despesa)} Kz` : "Valor excede o limite"}</p></div>
        <div className="rounded-[20px] border border-[#eee9e6] bg-white p-5"><p className="text-[12px] text-[#756d69]">Etapas concluídas</p><p className="mt-3 text-[28px] font-bold">{activos.filter((m) => m.estado === "concluido").length} / {activos.length}</p></div>
        <div className="rounded-[20px] border border-[#eee9e6] bg-white p-5"><p className="text-[12px] text-[#756d69]">Riscos abertos</p><p className="mt-3 text-[28px] font-bold">{dados.riscos.filter((r) => r.activo && r.estado === "aberto").length}</p></div>
      </div>
      {gestor && projecto.estado === "aprovado" && !projecto.em_edicao ? <button className={botao} disabled={ocupado} onClick={() => executar(() => iniciarExecucao(projecto.id))} type="button">Iniciar execução</button> : null}
      {(gestor || aprovador) && projecto.estado === "em_execucao" && !projecto.em_edicao ? <button className={botao} type="button" onClick={() => setTab("licoes")}>{gestor ? "Responder às perguntas para encerrar o projecto" : "Rever o encerramento do projecto"}</button> : null}
    </div> : null}
    {tab === "dip" ? <div className="space-y-4">
      {projecto.em_edicao && gestor && editorAberto ? <Editor key={`${projecto.id}-${projecto.em_edicao}`} dados={dados} onClose={() => { setEditorAberto(false); setTab("dip"); }} /> : null}
      {projecto.em_edicao && gestor && !editorAberto ? <button className={botao} type="button" onClick={() => setEditorAberto(true)}>Continuar a preencher o projecto</button> : null}
      {projecto.em_edicao ? <section className="rounded-[20px] border border-[#eee9e6] bg-white p-5">
        <h3 className="font-bold text-[#352d2e]">Pré-visualização do documento</h3>
        {!validacao.valido ? <div role="alert" className="mt-3 rounded-xl bg-red-50 p-4 text-[12px] text-red-800"><p className="font-bold">Ainda faltam respostas</p><ul className="mt-2 list-inside list-disc">{validacao.erros.map((e, i) => <li key={`${e.campo}-${i}`}>{e.mensagem.replaceAll("entregáveis", "entregas").replaceAll("entregável", "entrega")}</li>)}</ul></div> : !preview ? <p role="alert" className="mt-3 text-[12px] text-red-800">Não foi possível identificar todas as pessoas da equipa.</p> : <div className="mt-4 space-y-4">{preview.map((secao) => <div key={secao.titulo}><h4 className="text-[12px] font-bold text-[#762838]">{secao.titulo}</h4>{secao.itens.map((item, index) => <p key={index} className="mt-1 whitespace-pre-wrap break-words text-[12px] leading-5 text-[#625858]">{item}</p>)}</div>)}</div>}
        {aprovador && validacao.valido && preview ? <button className={`${botao} mt-5`} disabled={ocupado} onClick={() => executar(() => aprovarDip(projecto.id))} type="button">Aprovar e guardar documento</button> : null}
      </section> : gestor && projecto.estado !== "concluido" ? <section className="rounded-[20px] border border-[#eee9e6] bg-white p-5">
        <h3 className="font-bold text-[#352d2e]">Criar nova versão</h3>
        <p className="mt-1 text-[12px] text-[#817773]">A versão aprovada mantém-se no arquivo.</p>
        <label className="mt-3 block text-[11px] font-semibold">Motivo da alteração<textarea className={`${campo} min-h-20`} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
        <button className={`${botao} mt-3`} disabled={ocupado || !motivo.trim()} onClick={() => executar(async () => { await novaVersao(projecto.id, motivo); setEditorAberto(true); setTab("dip"); })} type="button">Criar rascunho da nova versão</button>
      </section> : null}
    </div> : null}
    {tab === "execucao" ? <div className="space-y-4">
      <section className="rounded-[20px] border border-[#eee9e6] bg-white p-5">
        <h3 className="font-bold text-[#352d2e]">Etapas importantes</h3>
        {activos.length ? activos.map((m) => <article key={m.id} className="border-t border-[#f1edeb] py-4">
          <div className="flex flex-wrap justify-between gap-2"><div><p className="text-[13px] font-semibold">{m.descricao}</p><p className="mt-1 text-[11px] text-[#817773]">Responsável: {nomes[m.responsavel_id] || "Nome não disponível"} · Prazo: {m.data_planeada}</p></div><span className="text-[11px] font-semibold text-[#762838]">{estadosMarco[m.estado]}</span></div>
          {projecto.estado === "em_execucao" && (gestor || m.responsavel_id === userId) ? <ActualizarMarco marco={m} projecto={projecto.id} ocupado={ocupado} executar={executar} /> : null}
        </article>) : <p className="mt-3 text-[12px] text-[#817773]">As etapas ficam disponíveis depois da aprovação do documento.</p>}
      </section>
      <section className="rounded-[20px] border border-[#eee9e6] bg-white p-5">
        <h3 className="font-bold text-[#352d2e]">Entregas</h3>
        {dados.entregaveis.filter((e) => e.activo).map((e) => <article key={e.id} className="border-t border-[#f1edeb] py-4">
          <div className="flex flex-wrap justify-between gap-2"><div><p className="text-[13px] font-semibold">{e.descricao}</p><p className="mt-1 text-[11px] text-[#817773]">Responsável: {nomes[e.responsavel_id] || "Nome não disponível"} · Prazo: {e.data_planeada}</p></div><span className="text-[11px] font-semibold text-[#762838]">{estadosMarco[e.estado]}</span></div>
          {projecto.estado === "em_execucao" && (gestor || e.responsavel_id === userId) ? <ActualizarMarco tipo="entregavel" marco={e} projecto={projecto.id} ocupado={ocupado} executar={executar} /> : null}
        </article>)}
      </section>
      <section className="rounded-[20px] border border-[#eee9e6] bg-white p-5">
        <h3 className="font-bold text-[#352d2e]">Riscos</h3>
        {dados.riscos.filter((r) => r.activo).map((r) => <article key={r.id} className="border-t border-[#f1edeb] py-4">
          <p className="text-[13px] font-semibold">{r.descricao}</p><p className="mt-1 text-[11px] text-[#817773]">Como prevenir: {r.mitigacao} · Responsável: {nomes[r.responsavel_id] || "Nome não disponível"} · {r.estado}</p>
          {projecto.estado === "em_execucao" && (gestor || r.responsavel_id === userId) ? <ActualizarRisco risco={r} projecto={projecto.id} ocupado={ocupado} executar={executar} /> : null}
        </article>)}
        {gestor && projecto.estado === "em_execucao" ? <div className="mt-3 grid gap-3 rounded-xl bg-[#faf8f7] p-4 md:grid-cols-2">
          <label className="text-[11px] font-semibold">Novo risco<input className={campo} value={riscoNome} onChange={(e) => setRiscoNome(e.target.value)} /></label>
          <label className="text-[11px] font-semibold">Como prevenir ou reduzir o risco?<input className={campo} value={riscoMitigacao} onChange={(e) => setRiscoMitigacao(e.target.value)} /></label>
          <label className="text-[11px] font-semibold">Responsável<select className={campo} value={riscoResponsavel} onChange={(e) => setRiscoResponsavel(e.target.value)}><option value="">Seleccionar</option>{pessoas.filter((p) => validacao.valido && validacao.dados.equipa.some((m) => m.userId === p.id)).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
          <button className={`${botao} justify-self-start self-end`} disabled={ocupado || !riscoNome.trim() || !riscoMitigacao.trim() || !riscoResponsavel} type="button" onClick={() => executar(async () => { await registarRisco(projecto.id, riscoNome, riscoMitigacao, riscoResponsavel); setRiscoNome(""); setRiscoMitigacao(""); setRiscoResponsavel(""); })}>Registar risco não previsto</button>
        </div> : null}
      </section>
      <section className="rounded-[20px] border border-[#eee9e6] bg-white p-5"><h3 className="font-bold text-[#352d2e]">Resultados dos objectivos</h3>
        {dados.resultados.filter((r) => r.activo).map((r) => <Resultado key={r.id} resultado={r} projecto={projecto.id} podeEditar={gestor && projecto.estado === "em_execucao"} ocupado={ocupado} executar={executar} />)}
      </section>
      <section className="rounded-[20px] border border-[#eee9e6] bg-white p-5">
        <h3 className="font-bold text-[#352d2e]">Despesas</h3>
        {dados.despesas.map((d) => <p key={d.id} className="mt-3 text-[12px] text-[#625858]">{d.data} · {d.categoria} · {formatKzInput(d.valor_centimos)} Kz · {d.nota}</p>)}
        {gestor && projecto.estado === "em_execucao" ? <div className="mt-4 grid gap-3 rounded-xl bg-[#faf8f7] p-4 md:grid-cols-2">
          <label className="text-[11px] font-semibold">Categoria<input className={campo} value={categoria} onChange={(e) => setCategoria(e.target.value)} /></label>
          <label className="text-[11px] font-semibold">Valor (Kz)<input className={campo} value={valor} onChange={(e) => setValor(e.target.value)} /></label>
          <label className="text-[11px] font-semibold">Data<input className={campo} type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>
          <label className="text-[11px] font-semibold">Nota<input className={campo} value={nota} onChange={(e) => setNota(e.target.value)} /></label>
          <button className={`${botao} justify-self-start`} disabled={ocupado || !categoria.trim() || !data || !nota.trim()} onClick={() => executar(async () => { const centimos = parseKzMinorUnits(valor); if (centimos === null) throw new Error("Indique um valor válido."); await registarDespesa(projecto.id, categoria, centimos, data, nota); setCategoria(""); setValor(""); setData(""); setNota(""); })} type="button">Registar despesa</button>
        </div> : null}
      </section>
    </div> : null}
    {tab === "licoes" ? projecto.estado === "em_execucao" && !projecto.em_edicao ? <LicoesForm key={projecto.revisao} dados={dados} /> : <p className="rounded-xl bg-white p-5 text-[12px] text-[#817773]">{projecto.estado === "concluido" ? "O relatório final encontra-se no arquivo de documentos." : "As perguntas de encerramento ficam disponíveis durante a execução, depois de aprovada a última versão do documento."}</p> : null}
    {tab === "documentos" ? <section className="rounded-[20px] border border-[#eee9e6] bg-white p-5"><h3 className="font-bold">Arquivo de documentos</h3>
      {dados.documentos.length ? dados.documentos.map((d) => <article key={d.id} className="border-t border-[#f1edeb] py-4 text-[12px]"><p className="font-bold">{d.tipo === "dip" ? "Documento de início" : "Documento de encerramento"} · v{d.versao}</p><p className="mt-1 text-[#817773]">Aprovado em {new Date(d.aprovado_em).toLocaleString("pt-PT", { timeZone: "Africa/Luanda" })} · {nomes[d.aprovado_por] || "Nome não disponível"}</p><p className="mt-1 break-all text-[#817773]">Código de verificação: {d.codigo_verificacao}</p>{d.motivo ? <p className="mt-1 text-[#817773]">Motivo: {d.motivo}</p> : null}<div className="mt-2 flex gap-4"><a className="font-bold !text-[#762838]" href={`/backoffice/projectos/${projecto.id}/documentos/${d.id}`} target="_blank" rel="noreferrer">Abrir documento</a><a className="font-bold !text-[#762838]" href={`/backoffice/projectos/${projecto.id}/documentos/${d.id}?download=1`}>Descarregar</a></div></article>) : <p className="mt-3 text-[12px] text-[#817773]">Ainda não há documentos arquivados.</p>}
    </section> : null}
    {tab === "historico" ? <section className="rounded-[20px] border border-[#eee9e6] bg-white p-5"><h3 className="font-bold">Histórico</h3>
      {dados.eventos.map((evento) => <article key={evento.id} className="border-t border-[#f1edeb] py-3 text-[12px]"><p className="font-semibold">{evento.tipo.replaceAll("_", " ")}</p><p className="mt-1 text-[#817773]">{nomes[evento.actor_id] || "Nome não disponível"} · {new Date(evento.criado_em).toLocaleString("pt-PT", { timeZone: "Africa/Luanda" })}</p><p className="mt-1 break-words text-[#625858]">{JSON.stringify(evento.detalhes)}</p></article>)}
    </section> : null}
  </section>;
}
