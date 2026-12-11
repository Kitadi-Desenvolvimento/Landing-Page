"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { validarDip } from "../../lib/projectos/dip";
import { licoesSchema } from "../../lib/projectos/licoes";
import { formatKzInput } from "../../lib/money";
import { compararOrcamento, compararPrazos } from "../../lib/projectos/calculos";
import { concluirProjecto, guardarLicoes, type carregarProjecto } from "./actions";
import ProjectWizardDialog from "./wizard-dialog";

type Dados = Awaited<ReturnType<typeof carregarProjecto>>;
const etapas = ["Resumo do projecto", "O que aconteceu?", "O que aprendemos?", "Rever e encerrar"];
const rascunhoSchema = z.object({
  etapaWizard: z.number().int().min(0).max(3).optional(),
  ambitoRealizado: z.string(), desvioAmbito: z.string(), correuBem: z.string(), correuMal: z.string(),
  causas: z.string(), mitigacaoRiscos: z.string(), recomendacoes: z.array(z.object({ accao: z.string(), responsavelId: z.string() })),
  avaliacaoEquipa: z.string(), avaliacaoCliente: z.string(),
});
const vazio = { etapaWizard: 0, ambitoRealizado: "", desvioAmbito: "", correuBem: "", correuMal: "", causas: "", mitigacaoRiscos: "", recomendacoes: [], avaliacaoEquipa: "", avaliacaoCliente: "" };
const field = "mt-1 block min-h-11 w-full rounded-xl border border-[#e9e3e0] bg-white px-3 py-2 text-sm";
const button = "min-h-11 rounded-full border border-[#e9e3e0] px-5 py-2 text-sm font-semibold text-[#762838] hover:bg-[#faf6f4] disabled:opacity-50";

export default function LicoesForm({ dados }: { dados: Dados }) {
  const router = useRouter();
  const { projecto, pessoas, userId, role } = dados;
  const [form, setForm] = useState(() => dados.licoes ? rascunhoSchema.parse(dados.licoes) : vazio);
  const [etapa, setEtapa] = useState(() => form.etapaWizard ?? 0);
  const revisaoActual = useRef(projecto.revisao);
  const [aberto, setAberto] = useState(true);
  const [mensagem, setMensagem] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const filaGravacao = useRef<Promise<void>>(Promise.resolve());
  const ultimoRascunhoGuardado = useRef(JSON.stringify({ form, etapa }));
  const guardarRef = useRef<(passo: number, automatico?: boolean) => Promise<boolean>>(async () => false);
  const gestor = role === "admin" || projecto.gestor_id === userId;
  const aprovador = role === "admin" || projecto.patrocinador_id === userId;
  const validacao = licoesSchema.safeParse(form);
  const dip = validarDip(projecto.rascunho);
  const gasto = dados.despesas.reduce((total, item) => total + item.valor_centimos, 0);
  const previsto = dip.valido
    ? dip.dados.orcamento.categorias.reduce((sum, item) => sum + item.valorCentimos, dip.dados.orcamento.reservaCentimos)
    : null;
  const comparacaoOrcamento = previsto !== null && Number.isSafeInteger(gasto) ? compararOrcamento(previsto, gasto) : null;
  const fimReal = projecto.concluido_em ?? new Date().toISOString();
  const comparacaoPrazo = dip.valido ? compararPrazos(dip.dados.identificacao.fim, fimReal) : null;

  async function guardar(proximaEtapa = etapa, automatico = false) {
    if (!gestor) return false;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!automatico) setOcupado(true);
    setMensagem(automatico ? "A guardar rascunho…" : "");
    try {
      const actual = { ...form, etapaWizard: proximaEtapa };
      const estadoGuardado = JSON.stringify({ form: actual, etapa: proximaEtapa });
      const gravacao = filaGravacao.current.then(async () => {
        const novaRevisao = await guardarLicoes(projecto.id, revisaoActual.current, actual);
        revisaoActual.current = novaRevisao;
        ultimoRascunhoGuardado.current = estadoGuardado;
      });
      filaGravacao.current = gravacao.then(() => {}, () => {});
      await gravacao;
      if (!automatico) {
        setForm(actual);
        setEtapa(proximaEtapa);
      }
      setMensagem("Respostas guardadas. Pode continuar mais tarde.");
      return true;
    } catch (error) {
      setMensagem(error instanceof Error ? error.message : "Não foi possível guardar as respostas.");
      return false;
    } finally {
      if (!automatico) setOcupado(false);
    }
  }

  async function guardarESair() {
    if (await guardar(etapa)) setAberto(false);
  }

  async function seguinte() {
    if (etapa < etapas.length - 1) {
      await guardar(etapa + 1);
      return;
    }
    if (!validacao.success) {
      setMensagem("Preencha as respostas indicadas antes de encerrar o projecto.");
      return;
    }
    if (gestor && !await guardar(etapa)) return;
    if (!gestor && !aprovador) return;
    if (!aprovador) {
      setAberto(false);
      setMensagem("As respostas foram guardadas. A pessoa indicada para aprovar ou um administrador pode encerrar o projecto.");
      return;
    }
    setOcupado(true);
    try {
      await concluirProjecto(projecto.id);
      setAberto(false);
      router.refresh();
    } catch (error) {
      setMensagem(error instanceof Error ? error.message : "Não foi possível encerrar o projecto.");
    } finally {
      setOcupado(false);
    }
  }

  async function voltar() {
    if (etapa > 0) await guardar(etapa - 1);
  }
  guardarRef.current = (passo, automatico) => guardar(passo, automatico);
  useEffect(() => {
    if (!gestor) return;
    const estado = JSON.stringify({ form, etapa });
    if (estado === ultimoRascunhoGuardado.current) return;
    setMensagem("Alterações por guardar.");
    timer.current = setTimeout(() => {
      timer.current = null;
      void guardarRef.current(etapa, true);
    }, 800);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [form, etapa, gestor]);

  if (!aberto) return <section className="rounded-[20px] border border-[#eee9e6] bg-white p-5">
    <h3 className="font-bold text-[#352d2e]">Encerramento do projecto</h3>
    <p className="mt-2 text-sm leading-6 text-[#817773]">{mensagem || "As suas respostas ficam guardadas como rascunho. Pode continuar quando estiver pronto."}</p>
    {gestor ? <button className={`${button} mt-4`} type="button" onClick={() => setAberto(true)}>Continuar respostas</button> : null}
  </section>;

  return <ProjectWizardDialog
    step={etapa}
    steps={etapas}
    title={etapas[etapa]}
    status={ocupado ? "A guardar respostas…" : mensagem || "As respostas são guardadas automaticamente. Também pode guardar e sair para continuar depois."}
    busy={ocupado}
    onClose={() => { if (gestor) void guardarESair(); else setAberto(false); }}
    footer={<>
      {gestor ? <button className="min-h-11 text-sm font-semibold text-[#817773] disabled:opacity-50" disabled={ocupado} type="button" onClick={() => void guardarESair()}>Guardar e sair</button> : <span />}
      <div className="flex flex-wrap gap-3">
        {etapa > 0 ? <button className={button} disabled={ocupado} type="button" onClick={() => void voltar()}>Voltar</button> : null}
        {etapa < etapas.length - 1 ? <button className="min-h-11 rounded-full bg-[#510f1d] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={ocupado || !gestor} type="button" onClick={() => void seguinte()}>Continuar</button> : <button className="min-h-11 rounded-full bg-[#510f1d] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={ocupado || !validacao.success} type="button" onClick={() => void seguinte()}>{aprovador ? "Aprovar e encerrar projecto" : "Guardar e enviar para aprovação"}</button>}
      </div>
    </>}
  >
    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7">
      {mensagem && !validacao.success && etapa === etapas.length - 1 ? <div role="alert" className="mb-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900"><p className="font-semibold">{mensagem}</p><ul className="mt-2 list-inside list-disc">{validacao.error.issues.map((issue, index) => <li key={`${issue.path.join(".")}-${index}`}>{issue.message}</li>)}</ul></div> : null}
      <fieldset disabled={ocupado || !gestor} className="space-y-4 disabled:opacity-70">
        {etapa === 0 ? <>
          <p className="text-sm leading-6 text-[#756d69]">Este resumo compara o plano aprovado com o que foi registado durante o projecto.</p>
          <section className="space-y-3 rounded-[20px] border border-[#eee9e6] bg-white p-5">
            <h3 className="font-bold text-[#352d2e]">Plano e resultado</h3>
            {dip.valido ? <>
              <p className="text-sm text-[#625858]">Prazo previsto: {dip.dados.identificacao.fim}</p>
              <p className="text-sm text-[#625858]">Conclusão: {comparacaoPrazo ? `${comparacaoPrazo.realizado} · ${comparacaoPrazo.desvioDias > 0 ? `${comparacaoPrazo.desvioDias} dias depois do previsto` : comparacaoPrazo.desvioDias < 0 ? `${Math.abs(comparacaoPrazo.desvioDias)} dias antes do previsto` : "na data prevista"}` : "—"}</p>
              <p className="text-sm text-[#625858]">Orçamento previsto: {previsto !== null ? formatKzInput(previsto) : "—"} Kz</p>
              <p className="text-sm text-[#625858]">Gastos registados: {Number.isSafeInteger(gasto) ? formatKzInput(gasto) : "Valor excede o limite"} Kz</p>
              {comparacaoOrcamento ? <p className="text-sm text-[#625858]">Diferença: {formatKzInput(comparacaoOrcamento.desvio)} Kz</p> : null}
              <p className="text-sm text-[#625858]">Entregas concluídas: {dados.entregaveis.filter((item) => item.activo && item.estado === "concluido").length} de {dados.entregaveis.filter((item) => item.activo).length}</p>
              {dados.resultados.filter((item) => item.activo).map((item) => <p key={item.id} className="text-sm text-[#625858]">{item.indicador}: previsto {item.meta} {item.unidade} · resultado {item.realizado === null ? "por registar" : `${item.realizado} ${item.unidade}`}</p>)}
            </> : <p role="alert" className="text-sm text-red-800">Não foi possível ler o documento aprovado.</p>}
          </section>
        </> : null}
        {etapa === 1 ? <>
          <p className="text-sm leading-6 text-[#756d69]">Conte como terminou o trabalho e o que ajudou ou dificultou a equipa.</p>
          {([
            ["ambitoRealizado", "O que foi realmente feito?"],
            ["desvioAmbito", "O que ficou diferente do plano? Porquê?"],
            ["correuBem", "O que correu bem?"],
            ["correuMal", "O que correu mal?"],
            ["causas", "O que causou esses problemas?"],
          ] as const).map(([key, label]) => <label key={key} className="block text-sm font-semibold text-[#5e5552]">{label}<textarea className={`${field} min-h-24`} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></label>)}
        </> : null}
        {etapa === 2 ? <>
          <p className="text-sm leading-6 text-[#756d69]">Registe como foram tratados os riscos e o que recomenda para projectos futuros.</p>
          <label className="block text-sm font-semibold text-[#5e5552]">Que problemas ou riscos aconteceram? O que foi feito para os resolver?<textarea className={`${field} min-h-24`} value={form.mitigacaoRiscos} onChange={(event) => setForm({ ...form, mitigacaoRiscos: event.target.value })} /></label>
          <h3 className="font-bold text-[#352d2e]">Recomendações para a próxima vez</h3>
          {form.recomendacoes.map((item, index) => <div key={index} className="space-y-3 rounded-xl bg-[#faf8f7] p-4">
            <label className="block text-sm font-semibold text-[#5e5552]">O que recomenda?<textarea className={`${field} min-h-20`} value={item.accao} onChange={(event) => setForm({ ...form, recomendacoes: form.recomendacoes.map((current, position) => position === index ? { ...current, accao: event.target.value } : current) })} /></label>
            <label className="block text-sm font-semibold text-[#5e5552]">Quem ficará responsável?<select className={field} value={item.responsavelId} onChange={(event) => setForm({ ...form, recomendacoes: form.recomendacoes.map((current, position) => position === index ? { ...current, responsavelId: event.target.value } : current) })}><option value="">Seleccionar pessoa</option>{pessoas.map((person) => <option key={person.id} value={person.id}>{person.nome}</option>)}</select></label>
            <button className="text-sm font-semibold text-[#762838] underline" type="button" onClick={() => setForm({ ...form, recomendacoes: form.recomendacoes.filter((_, position) => position !== index) })}>Remover recomendação</button>
          </div>)}
          <button className={button} type="button" onClick={() => setForm({ ...form, recomendacoes: [...form.recomendacoes, { accao: "", responsavelId: "" }] })}>Adicionar recomendação</button>
          <label className="block text-sm font-semibold text-[#5e5552]">Como avalia o trabalho da equipa? (opcional)<textarea className={`${field} min-h-20`} value={form.avaliacaoEquipa} onChange={(event) => setForm({ ...form, avaliacaoEquipa: event.target.value })} /></label>
          <label className="block text-sm font-semibold text-[#5e5552]">Como avalia o resultado para o cliente? (opcional)<textarea className={`${field} min-h-20`} value={form.avaliacaoCliente} onChange={(event) => setForm({ ...form, avaliacaoCliente: event.target.value })} /></label>
        </> : null}
        {etapa === 3 ? <section className="space-y-3 rounded-[20px] border border-[#eee9e6] bg-white p-5">
          <h3 className="font-bold text-[#352d2e]">Antes de encerrar</h3>
          <p className="text-sm leading-6 text-[#756d69]">Confira as respostas. Ao aprovar, será criado o documento final e o projecto ficará fechado.</p>
          {validacao.success ? <p className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">As respostas estão completas.</p> : <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900"><p className="font-semibold">Ainda faltam respostas:</p><ul className="mt-2 list-inside list-disc">{validacao.error.issues.map((issue, index) => <li key={`${issue.path.join(".")}-${index}`}>{issue.message}</li>)}</ul></div>}
          {!aprovador && validacao.success ? <p className="text-sm text-[#625858]">Depois de guardar, a pessoa indicada para aprovar ou um administrador poderá encerrar o projecto.</p> : null}
        </section> : null}
      </fieldset>
    </div>
  </ProjectWizardDialog>;
}
