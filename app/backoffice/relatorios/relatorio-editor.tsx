"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { actualizarRelatorioSubmetido, carregarRelatorio, gerarResumoAction, guardarRascunho, iniciarRelatorio, submeterRelatorio } from "./actions";
import { hojeLuanda, validarEtapa, type Rascunho } from "../../lib/relatorios/validacao";
import { reconciliarContinuacoes } from "../../lib/relatorios/continuacoes";
import { DateField } from "../date-field";
import CopiarResumo from "./copiar-resumo";
import { PageIntro } from "../ui";

type Relatorio = Awaited<ReturnType<typeof carregarRelatorio>>;
const titulos = ["Pendentes de ontem", "Resultados do dia", "Pendentes abertos", "Bloqueios e riscos", "Top 3 de amanhã", "Resumo e submissão"];
const input = "mt-1 w-full min-h-11 rounded-xl border border-[#ded7d4] bg-white px-3 py-2 text-sm text-[#302829]";
const button = "min-h-11 rounded-full bg-[#510f1d] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50";
const secondary = "min-h-11 rounded-full border border-[#ded7d4] px-5 py-2 text-sm font-semibold text-[#510f1d] disabled:opacity-50";
const causas = [["dependencia_terceiros", "Dependência de terceiros"], ["falta_recurso", "Falta de recurso"], ["prioridade_mudou", "Prioridade mudou"], ["esquecimento", "Esquecimento"], ["outro", "Outro"]];

function Label({ text, children }: { text: string; children: React.ReactNode }) {
  return <label className="block text-sm font-semibold text-[#5e5552]">{text}{children}</label>;
}
function EscolhaSimNao({ value, onChange }: { value: boolean | null; onChange: (v: boolean | null) => void }) {
  return <select className={input} value={value === null ? "" : value ? "sim" : "nao"} onChange={(e) => onChange(e.target.value === "" ? null : e.target.value === "sim")}><option value="">Seleccione</option><option value="sim">Sim</option><option value="nao">Não</option></select>;
}
function DateInput({ value, onChange, min }: { value: string; onChange: (v: string) => void; min?: string }) {
  return <DateField className={input} mode="date" value={value} min={min} onChange={(e) => onChange(e.target.value)} />;
}

function ModalRelatorio({ etapa, total, titulo, estado, ocupado, editando, onClose, children }: {
  etapa: number; total: number; titulo: string; estado: string; ocupado: boolean;
  editando: boolean; onClose: () => void; children: React.ReactNode;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const element = dialogo.current;
    element?.showModal();
    return () => { if (element?.open) element.close(); };
  }, []);

  useEffect(() => { heading.current?.focus(); }, [etapa]);

  return <dialog ref={dialogo} aria-labelledby="relatorio-etapa" onCancel={(event) => {
    event.preventDefault();
    if (!ocupado) onClose();
  }} className="m-auto max-h-[100dvh] w-full max-w-[760px] overflow-hidden rounded-none border-0 bg-white p-0 text-[#302829] shadow-2xl backdrop:bg-[#241014]/60 sm:max-h-[92dvh] sm:rounded-[24px]">
    <div className="flex max-h-[100dvh] min-h-[min(100dvh,600px)] flex-col sm:max-h-[92dvh]">
      <header className="border-b border-[#eee9e6] px-5 pb-4 pt-5 sm:px-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#a69c98]">Relatório diário · Etapa {etapa + 1} de {total}</p>
            <h2 id="relatorio-etapa" ref={heading} tabIndex={-1} className="mt-1 text-xl font-bold outline-none">{titulo}</h2>
          </div>
          <button type="button" disabled={ocupado} onClick={onClose} aria-label={editando ? "Cancelar edição" : "Guardar e fechar relatório"} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#eee9e6] text-xl text-[#716a69] disabled:opacity-50">×</button>
        </div>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#f1ece9]" role="progressbar" aria-label="Progresso do relatório" aria-valuemin={1} aria-valuemax={total} aria-valuenow={etapa + 1}>
          <div className="h-full rounded-full bg-[#510f1d] transition-[width]" style={{ width: `${((etapa + 1) / total) * 100}%` }} />
        </div>
        <p className="mt-2 text-[11px] text-[#817773]" role="status">{estado}</p>
      </header>
      {children}
    </div>
  </dialog>;
}

export default function RelatorioEditor() {
  const [rel, setRel] = useState<Relatorio | null>(null);
  const [dados, setDados] = useState<Rascunho | null>(null);
  const [etapa, setEtapa] = useState(0);
  const [erro, setErro] = useState("");
  const [estado, setEstado] = useState("A carregar…");
  const [ocupado, setOcupado] = useState(false);
  const [resumoActual, setResumoActual] = useState(false);
  const [aberto, setAberto] = useState(true);
  const [editando, setEditando] = useState(false);
  const editandoRef = useRef(false);
  const dadosRef = useRef<Rascunho | null>(null);
  const relRef = useRef<Relatorio | null>(null);
  const versao = useRef(0);
  const revisao = useRef(0);
  const guardada = useRef(0);
  const fila = useRef<Promise<void>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    let active = true;
    const revisaoActual = revisao;
    iniciarRelatorio().then(carregarRelatorio).then((value) => {
      if (!active) return;
      relRef.current = value;
      dadosRef.current = value.dados;
      versao.current = value.versao;
      setRel(value);
      setDados(value.dados);
      setEtapa(value.dados.pendentes.length ? 0 : 1);
      setEstado(value.estado === "submetido" ? "Submetido" : "Rascunho guardado");
    }).catch((e: unknown) => { if (active) { setErro(e instanceof Error ? e.message : "Não foi possível carregar o relatório."); setEstado(""); } });
    const avisar = (event: BeforeUnloadEvent) => {
      if (guardada.current < revisao.current) event.preventDefault();
    };
    const navegar = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || event.defaultPrevented || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target ||
          guardada.current >= revisao.current) return;
      event.preventDefault();
      event.stopPropagation();
      if (editandoRef.current) {
        if (window.confirm("As alterações ainda não foram guardadas. Pretende sair e descartá-las?")) {
          guardada.current = revisao.current;
          window.location.assign(link.href);
        }
        return;
      }
      void flushRef.current().then(() => window.location.assign(link.href)).catch((e: unknown) => {
        setEstado("Não guardado");
        setErro(e instanceof Error ? e.message : "Não foi possível guardar.");
      });
    };
    window.addEventListener("beforeunload", avisar);
    document.addEventListener("click", navegar, true);
    return () => {
      active = false;
      window.removeEventListener("beforeunload", avisar);
      document.removeEventListener("click", navegar, true);
      if (guardada.current < revisaoActual.current) void flushRef.current().catch((e: unknown) => console.error("[relatorios] rascunho não guardado", e));
    };
  }, []);

  function flush() {
    if (editandoRef.current) return Promise.resolve();
    if (timer.current) clearTimeout(timer.current);
    const run = fila.current.catch(() => {}).then(async () => {
      while (guardada.current < revisao.current) {
        const current = dadosRef.current;
        const report = relRef.current;
        if (!current || !report) throw new Error("O relatório ainda não está disponível.");
        const revision = revisao.current;
        setEstado("A guardar…");
        versao.current = await guardarRascunho(report.id, versao.current, current);
        guardada.current = revision;
      }
      setEstado("Rascunho guardado");
      setErro("");
    });
    fila.current = run;
    return run;
  }
  flushRef.current = flush;

  function alterar(next: Rascunho, alteraConteudo = true) {
    const value = editando && rel?.top3Bloqueado ? next : reconciliarContinuacoes(next);
    dadosRef.current = value;
    setDados(value);
    revisao.current++;
    if (alteraConteudo) setResumoActual(false);
    setEstado("Alterações por guardar");
    if (editandoRef.current) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void flush().catch((e: unknown) => { setEstado("Não guardado"); setErro(e instanceof Error ? e.message : "Não foi possível guardar."); });
    }, 800);
  }

  async function seguinte() {
    if (!dados) return;
    const bloqueado = editando && !!rel?.top3Bloqueado;
    const erroEtapa = validarEtapa(dados, etapa, hojeLuanda(), bloqueado);
    const faltamContinuacoes = !bloqueado && etapa === 0 && dados.pendentes.some((p) => p.estado && p.estado !== "feito" && p.incluirTop3 && !dados.top3.some((t) => t.origemId === p.top3Id));
    if (erroEtapa || faltamContinuacoes) {
      setErro(erroEtapa ?? "Não há lugar para todas as continuações. Remova uma tarefa livre do Top 3 ou desmarque a continuação.");
      return;
    }
    setOcupado(true);
    try { await flush(); setErro(""); setEtapa((v) => v + 1); }
    catch (e) { setErro(e instanceof Error ? e.message : "Não foi possível guardar."); }
    finally { setOcupado(false); }
  }

  async function gerar() {
    if (!rel || !dados) return;
    if (dados.resumoTexto.trim() && !window.confirm("Gerar novamente substitui o texto actual do resumo, incluindo as suas edições. Continuar?")) return;
    setOcupado(true);
    try {
      await flush();
      const resumo = await gerarResumoAction(rel.id, dadosRef.current!);
      alterar({ ...dadosRef.current!, resumoTexto: resumo }, false);
      await flush();
      setResumoActual(true);
    } catch (e) { setErro(e instanceof Error ? e.message : "Não foi possível gerar o resumo."); }
    finally { setOcupado(false); }
  }

  async function submeter() {
    if (!rel || !dadosRef.current || !resumoActual) return;
    setOcupado(true);
    try {
      await flush();
      if (editando) await actualizarRelatorioSubmetido(rel.id, versao.current, dadosRef.current);
      else await submeterRelatorio(rel.id, versao.current, dadosRef.current);
      const actualizado = await carregarRelatorio(rel.id);
      relRef.current = actualizado; dadosRef.current = actualizado.dados; versao.current = actualizado.versao;
      guardada.current = revisao.current; setDados(actualizado.dados);
      editandoRef.current = false; setEditando(false);
      setRel(actualizado); setEstado("Submetido"); setAberto(false);
    } catch (e) { setErro(e instanceof Error ? e.message : "Não foi possível submeter."); }
    finally { setOcupado(false); }
  }

  async function fechar() {
    if (ocupado) return;
    if (editando) {
      if (guardada.current < revisao.current && !window.confirm("As alterações ainda não foram guardadas. Pretende descartá-las?")) return;
      guardada.current = revisao.current;
      dadosRef.current = rel?.dados ?? null;
      setDados(rel?.dados ?? null);
      editandoRef.current = false; setEditando(false);
      setErro(""); setEstado("Submetido"); setAberto(false);
      return;
    }
    setOcupado(true);
    try { await flush(); setErro(""); setAberto(false); }
    catch (e) { setEstado("Não guardado"); setErro(e instanceof Error ? e.message : "Não foi possível guardar."); }
    finally { setOcupado(false); }
  }

  if (!rel || !dados) return <div><PageIntro eyebrow="Relatório diário" title="Novo relatório" description="Registe os resultados e compromissos do dia." /><p role={erro ? "alert" : undefined} className="mt-4 text-sm">{erro || estado}</p></div>;
  if (rel.estado === "submetido" && !editando) return <section><PageIntro eyebrow="Relatório diário" title="Relatório submetido" description={rel.podeEditar ? "Pode corrigir o seu relatório durante o dia de hoje." : "O relatório está disponível para consulta."} />{rel.podeEditar ? <button className={`${button} mt-5`} type="button" onClick={() => { editandoRef.current = true; setEditando(true); setAberto(true); setEtapa(dados.pendentes.length ? 0 : 1); setResumoActual(false); setEstado("As alterações só são guardadas ao confirmar."); }}>Editar relatório</button> : null}<pre className="mt-5 whitespace-pre-wrap break-words rounded-[22px] border border-[#eee9e6] bg-white p-5 text-[12px] leading-6 text-[#625858]">{rel.dados.resumoTexto}</pre><CopiarResumo texto={rel.dados.resumoTexto} /><div className="mt-4 flex gap-4"><Link className="text-[11px] font-bold text-[#8a5b38]" href={`/backoffice/relatorios/${rel.id}`}>Ver PDF →</Link><Link className="text-[11px] font-bold text-[#8a5b38]" href="/backoffice/relatorios/meus">Ver histórico →</Link></div></section>;

  const updateP = (i: number, patch: Partial<Rascunho["pendentes"][number]>) => alterar({ ...dados, pendentes: dados.pendentes.map((p, index) => index === i ? {
    ...p, ...patch,
    ...(editando && rel.top3Bloqueado ? { incluirTop3: dados.top3.some((t) => t.origemId === p.top3Id) } : {}),
  } : p) });
  const updateR = (i: number, patch: Partial<Rascunho["resultados"][number]>) => alterar({ ...dados, resultados: dados.resultados.map((p, index) => index === i ? { ...p, ...patch } : p) });
  const updateA = (i: number, patch: Partial<Rascunho["abertos"][number]>) => alterar({ ...dados, abertos: dados.abertos.map((p, index) => index === i ? { ...p, ...patch } : p) });
  const updateB = (i: number, patch: Partial<Rascunho["bloqueios"][number]>) => alterar({ ...dados, bloqueios: dados.bloqueios.map((p, index) => index === i ? { ...p, ...patch } : p) });
  const updateT = (i: number, patch: Partial<Rascunho["top3"][number]>) => alterar({ ...dados, top3: dados.top3.map((p, index) => index === i ? { ...p, ...patch } : p) });
  const hoje = hojeLuanda();
  const etapas = dados.pendentes.length ? titulos : titulos.slice(1);
  const etapaVisivel = dados.pendentes.length ? etapa : etapa - 1;
  return (
    <div className="max-w-4xl">
      <PageIntro eyebrow="Relatório diário" title={editando ? "Editar relatório" : "Novo relatório"} description={editando ? "Corrija as respostas e confirme as alterações no final." : "Conte-nos como correu o seu dia. Pode guardar o rascunho e continuar mais tarde."} />
      <div className="mt-5 rounded-[22px] border border-[#eee9e6] bg-white p-5 sm:p-6">
        <p className="text-sm text-[#756d69]">{editando ? "O relatório submetido mantém-se visível até confirmar as alterações. A edição não é guardada automaticamente." : "As suas respostas são guardadas automaticamente. Reveja o resumo antes de enviar o relatório."}</p>
        <button className={`${button} mt-4`} type="button" onClick={() => setAberto(true)}>Continuar relatório</button>
      </div>
      {aberto ? <ModalRelatorio etapa={etapaVisivel} total={etapas.length} titulo={titulos[etapa]} estado={estado} ocupado={ocupado} editando={editando} onClose={() => void fechar()}>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7">
      {erro ? <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p> : null}
      <fieldset disabled={ocupado} className="space-y-4 disabled:opacity-70">
        {etapa === 0 && <><p className="text-sm leading-6 text-[#756d69]">Ontem definiu estes compromissos. Como correu cada um deles?</p>{editando && rel.top3Bloqueado ? <p className="text-sm text-[#817773]">O Top 3 já foi utilizado noutro relatório; as suas tarefas e continuações não podem ser alteradas.</p> : null}</>}
        {etapa === 0 && dados.pendentes.map((p, i) => <div key={p.id} className="space-y-3 rounded-2xl border border-[#eee9e6] bg-[#fcfbfa] p-4">
          <p className="text-xs font-semibold text-[#a09793]">Compromisso {i + 1} de {dados.pendentes.length}</p>
          <h3 className="font-bold">{p.tarefa}</h3>
          <p className="text-sm text-[#817773]">Resultado esperado: {p.resultadoEsperado}</p>
          <Label text="Conseguiu concluir esta tarefa?"><select className={input} value={p.estado} onChange={(e) => updateP(i, { estado: e.target.value as typeof p.estado })}><option value="">Escolha uma resposta</option><option value="feito">Sim, concluí</option><option value="parcial">Concluí parcialmente</option><option value="nao_feito">Ainda não concluí</option></select></Label>
          {p.estado && p.estado !== "feito" ? <>
            <Label text="O que impediu a conclusão?"><input className={input} maxLength={500} value={p.motivo} onChange={(e) => updateP(i, { motivo: e.target.value })} /></Label>
            <Label text="Qual foi a principal causa?"><select className={input} value={p.tipoCausa} onChange={(e) => updateP(i, { tipoCausa: e.target.value as typeof p.tipoCausa })}><option value="">Escolha uma causa</option>{causas.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></Label>
            <Label text="Quando prevê concluir?"><DateInput min={hoje} value={p.novaData} onChange={(novaData) => updateP(i, { novaData })} /></Label>
            <Label text="Precisa de apoio da Direcção?"><EscolhaSimNao value={p.precisaDo} onChange={(precisaDo) => updateP(i, { precisaDo })} /></Label>
            {p.precisaDo ? <Label text="Em que precisa de apoio?"><input className={input} maxLength={500} value={p.precisaDoDetalhe} onChange={(e) => updateP(i, { precisaDoDetalhe: e.target.value })} /></Label> : null}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={editando && rel.top3Bloqueado} checked={p.incluirTop3} onChange={(e) => updateP(i, { incluirTop3: e.target.checked })} /> Incluir no Top 3 de amanhã</label>
          </> : null}
        </div>)}
        {etapa === 0 && !(editando && rel.top3Bloqueado) && dados.pendentes.some((p) => p.estado && p.estado !== "feito" && p.incluirTop3 && !dados.top3.some((t) => t.origemId === p.top3Id)) ? <button className={secondary} type="button" onClick={() => {
          const index = dados.top3.findLastIndex((t) => !t.origemId);
          if (index >= 0) alterar({ ...dados, top3: dados.top3.filter((_, i) => i !== index) });
        }}>Remover última tarefa livre do Top 3</button> : null}
        {etapa === 1 && <><p className="text-sm leading-6 text-[#756d69]">{rel.nome !== "Colaborador" ? `${rel.nome}, o` : "O"} que conseguiu realizar hoje? Partilhe entre um e três resultados concretos.</p>{dados.resultados.map((r, i) => <div key={i} className="space-y-3 rounded-2xl border border-[#eee9e6] bg-[#fcfbfa] p-4">
          <Label text={`Qual foi o seu ${i + 1}.º resultado?`}><input className={input} maxLength={500} value={r.descricao} onChange={(e) => updateR(i, { descricao: e.target.value })} /></Label>
          <Label text="Há um valor ou número a destacar? (opcional)"><input className={input} maxLength={120} value={r.valor} onChange={(e) => updateR(i, { valor: e.target.value })} /></Label>
          <button type="button" className="text-sm text-[#8b2437] underline" onClick={() => alterar({ ...dados, resultados: dados.resultados.filter((_, n) => n !== i) })}>Remover</button>
        </div>)}{dados.resultados.length < 3 ? <button className={secondary} type="button" onClick={() => alterar({ ...dados, resultados: [...dados.resultados, { descricao: "", valor: "" }] })}>Adicionar resultado</button> : null}</>}
        {etapa === 2 && <><p className="text-sm leading-6 text-[#756d69]">Tem alguma tarefa ainda em aberto que a equipa deva acompanhar?</p>{dados.abertos.map((p, i) => <div key={i} className="space-y-3 rounded-2xl border border-[#eee9e6] bg-[#fcfbfa] p-4">
          <Label text="Que tarefa está em aberto?"><input className={input} maxLength={500} value={p.tarefa} onChange={(e) => updateA(i, { tarefa: e.target.value })} /></Label>
          <Label text="Quem é responsável?"><input className={input} maxLength={120} value={p.dono} onChange={(e) => updateA(i, { dono: e.target.value })} /></Label>
          <Label text="Qual é o prazo?"><DateInput value={p.prazo} onChange={(prazo) => updateA(i, { prazo })} /></Label>
          <Label text="Qual é o próximo passo?"><input className={input} maxLength={500} value={p.proximoPasso} onChange={(e) => updateA(i, { proximoPasso: e.target.value })} /></Label>
          <button type="button" className="text-sm text-[#8b2437] underline" onClick={() => alterar({ ...dados, abertos: dados.abertos.filter((_, n) => n !== i) })}>Remover</button>
        </div>)}<button className={secondary} type="button" onClick={() => alterar({ ...dados, abertos: [...dados.abertos, { tarefa: "", dono: "", prazo: "", proximoPasso: "" }] })}>Adicionar pendente</button></>}
        {etapa === 3 && <><p className="text-sm leading-6 text-[#756d69]">Encontrou algum bloqueio ou risco que possa afectar o trabalho?</p>{dados.bloqueios.map((b, i) => <div key={i} className="space-y-3 rounded-2xl border border-[#eee9e6] bg-[#fcfbfa] p-4">
          <Label text="O que está a acontecer?"><input className={input} maxLength={500} value={b.descricao} onChange={(e) => updateB(i, { descricao: e.target.value })} /></Label>
          <Label text="Qual é a urgência?"><select className={input} value={b.urgencia} onChange={(e) => updateB(i, { urgencia: e.target.value as typeof b.urgencia })}><option value="">Seleccione</option><option value="baixa">Baixa</option><option value="media">Média</option><option value="alta">Alta</option></select></Label>
          <Label text="O que pode ser feito para reduzir o impacto?"><input className={input} maxLength={500} value={b.mitigacao} onChange={(e) => updateB(i, { mitigacao: e.target.value })} /></Label>
          <Label text="Precisa de apoio da Direcção?"><EscolhaSimNao value={b.precisaDo} onChange={(precisaDo) => updateB(i, { precisaDo })} /></Label>
          <button type="button" className="text-sm text-[#8b2437] underline" onClick={() => alterar({ ...dados, bloqueios: dados.bloqueios.filter((_, n) => n !== i) })}>Remover</button>
        </div>)}<button className={secondary} type="button" onClick={() => alterar({ ...dados, bloqueios: [...dados.bloqueios, { descricao: "", urgencia: "", mitigacao: "", precisaDo: null }] })}>Adicionar bloqueio</button></>}
        {etapa === 4 && <><p className="text-sm leading-6 text-[#756d69]">{editando && rel.top3Bloqueado ? "Este Top 3 já foi utilizado noutro relatório e não pode ser alterado." : "Quais são as três prioridades para amanhã? As tarefas que decidiu continuar já contam para as três."}</p>{dados.top3.map((t, i) => <div key={t.origemId || i} className="space-y-3 rounded-2xl border border-[#eee9e6] bg-[#fcfbfa] p-4">
          <p className="text-sm font-bold">Tarefa {i + 1}{t.origemId ? " · Continuação" : ""}</p>
          <Label text="O que vai fazer?"><input className={input} disabled={editando && rel.top3Bloqueado} maxLength={500} value={t.tarefa} onChange={(e) => updateT(i, { tarefa: e.target.value })} /></Label>
          <Label text="Que resultado espera alcançar?"><input className={input} disabled={editando && rel.top3Bloqueado} maxLength={500} value={t.resultadoEsperado} onChange={(e) => updateT(i, { resultadoEsperado: e.target.value })} /></Label>
          {!t.origemId && !(editando && rel.top3Bloqueado) ? <button type="button" className="text-sm text-[#8b2437] underline" onClick={() => alterar({ ...dados, top3: dados.top3.filter((_, n) => n !== i) })}>Remover</button> : null}
        </div>)}{dados.top3.length < 3 && !(editando && rel.top3Bloqueado) ? <button className={secondary} type="button" onClick={() => alterar({ ...dados, top3: [...dados.top3, { tarefa: "", resultadoEsperado: "", origemId: "" }] })}>Adicionar tarefa</button> : null}</>}
        {etapa === 5 && <><p className="text-sm leading-6 text-[#756d69]">Está quase! Gere o resumo e confirme se reflecte o seu dia. Pode editá-lo antes de enviar.</p>
          <button className={secondary} type="button" onClick={() => void gerar()}>Gerar resumo</button>
          <Label text="Resumo"><textarea className={`${input} min-h-80`} maxLength={20000} value={dados.resumoTexto} onChange={(e) => alterar({ ...dados, resumoTexto: e.target.value }, false)} /></Label>
          {!resumoActual && dados.resumoTexto ? <p className="text-sm text-amber-800">O texto guardado foi preservado. Gere o resumo para validar os dados actuais antes de submeter.</p> : null}
          <CopiarResumo texto={dados.resumoTexto} />
        </>}
      </fieldset>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eee9e6] bg-white px-5 py-4 sm:px-7">
        <button className="min-h-11 text-sm font-semibold text-[#817773] disabled:opacity-50" disabled={ocupado} type="button" onClick={() => void fechar()}>{editando ? "Cancelar edição" : "Guardar e sair"}</button>
        <div className="flex flex-wrap gap-3">
        {etapa > (dados.pendentes.length ? 0 : 1) ? <button className={secondary} disabled={ocupado} type="button" onClick={() => { setErro(""); setEtapa((e) => e - 1); }}>Voltar</button> : null}
        {etapa < 5 ? <button className={button} disabled={ocupado} type="button" onClick={() => void seguinte()}>{etapa === 2 && !dados.abertos.length ? "Não tenho pendentes" : etapa === 3 && !dados.bloqueios.length ? "Não tenho bloqueios" : "Continuar"}</button> : <button className={button} disabled={ocupado || !resumoActual || !dados.resumoTexto.trim()} type="button" onClick={() => void submeter()}>{editando ? "Guardar alterações" : "Submeter relatório"}</button>}
        </div>
      </div>
      </ModalRelatorio> : null}
    </div>
  );
}
