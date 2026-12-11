"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { criarProjecto, type listarProjectos, type referenciasProjectos } from "./actions";
import ProjectWizardDialog from "./wizard-dialog";
import useWizardToast from "./use-wizard-toast";

type Props = Awaited<ReturnType<typeof listarProjectos>> & { referencias: Awaited<ReturnType<typeof referenciasProjectos>> | null };
const estados = { rascunho: "Rascunho", aprovado: "Aprovado", em_execucao: "Em execução", concluido: "Concluído" };
const campo = "mt-1.5 block min-h-10 w-full rounded-xl border border-[#e9e3e0] bg-white px-3 text-[12px] text-[#302829]";
const ajudaSelecao = {
  cliente: {
    titulo: "Cliente",
    orientacao: "Escolha o contacto ou a organização para quem este projecto será realizado.",
    exemplo: "Exemplo: Empresa Horizonte, se o projecto for implementar um sistema pedido por essa empresa.",
  },
  gestor: {
    titulo: "Gestor do projecto",
    orientacao: "Escolha a pessoa que irá coordenar o trabalho, acompanhar as etapas e manter a equipa alinhada.",
    exemplo: "Exemplo: Ana, se ela for responsável por organizar as tarefas e acompanhar os prazos.",
  },
  aprovador: {
    titulo: "Pessoa que aprova",
    orientacao: "Escolha quem poderá rever e aprovar o documento de início e o encerramento do projecto.",
    exemplo: "Exemplo: o responsável da área que pediu o projecto ou um membro da Direcção.",
  },
};

function AjudaSelecaoDialog({ campo, onClose }: { campo: keyof typeof ajudaSelecao; onClose: () => void }) {
  const ajuda = ajudaSelecao[campo];
  return <ProjectWizardDialog
    step={0}
    steps={[]}
    title={`Como escolher: ${ajuda.titulo}`}
    status="Orientação e exemplo prático"
    busy={false}
    showProgress={false}
    onClose={onClose}
    footer={<button className="min-h-11 rounded-full bg-[#510f1d] px-5 py-2 text-sm font-semibold text-white" type="button" onClick={onClose}>Entendi</button>}
  >
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-6 sm:px-7">
      <p className="text-sm leading-6 text-[#625858]">{ajuda.orientacao}</p>
      <div className="rounded-2xl border border-[#eee9e6] bg-[#faf8f7] p-4">
        <p className="text-[11px] font-bold uppercase tracking-wide text-[#762838]">Exemplo</p>
        <p className="mt-2 text-sm leading-6 text-[#352d2e]">{ajuda.exemplo}</p>
      </div>
    </div>
  </ProjectWizardDialog>;
}

export default function ProjectosLista({ projectos, userId, role, referencias }: Props) {
  const router = useRouter();
  const { message: toastMessage, show: showToast, dismiss: dismissToast } = useWizardToast();
  const [aberto, setAberto] = useState(false);
  const [cliente, setCliente] = useState("");
  const [gestor, setGestor] = useState(role === "manager" ? userId : "");
  const [patrocinador, setPatrocinador] = useState("");
  const [erro, setErro] = useState("");
  const [tentouAvancar, setTentouAvancar] = useState(false);
  const [ajudaAberta, setAjudaAberta] = useState<keyof typeof ajudaSelecao | null>(null);
  const [ocupado, iniciar] = useTransition();
  const classeCliente = `${campo} ${tentouAvancar && !cliente ? "border-red-500 ring-1 ring-red-300" : ""}`;
  const classeGestor = `${campo} ${tentouAvancar && !gestor ? "border-red-500 ring-1 ring-red-300" : ""}`;
  const classeAprovador = `${campo} ${tentouAvancar && !patrocinador ? "border-red-500 ring-1 ring-red-300" : ""}`;
  function criar() {
    if (!cliente || !gestor || !patrocinador) {
      setTentouAvancar(true);
      showToast("Preencha os campos obrigatórios assinalados antes de continuar.");
      return;
    }
    setTentouAvancar(false);
    setErro("");
    iniciar(async () => {
      try {
        const id = await criarProjecto(cliente, gestor, patrocinador);
        router.push(`/backoffice/projectos/${id}`);
      }
      catch (error) { setErro(error instanceof Error ? error.message : "Não foi possível criar o projecto."); }
    });
  }
  return <section className="min-w-0">
    <div className="rounded-[24px] bg-[#510f1d] px-6 py-7 text-white sm:px-8">
      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#e2bd72]">Gestão · Projectos</p>
      <h2 className="mt-2 text-[30px] font-bold">Projectos</h2>
      <p className="mt-2 text-[13px] leading-6 text-white/80">Crie, acompanhe e encerre projectos num só lugar.</p>
      {referencias ? <button className="mt-5 min-h-10 rounded-full bg-white px-5 text-[12px] font-bold text-[#510f1d]" onClick={() => { dismissToast(); setTentouAvancar(false); setAberto(true); }} type="button">+ Criar projecto</button> : null}
    </div>
    {aberto && referencias ? <ProjectWizardDialog
      step={0}
      steps={[]}
      title="Começar um projecto"
      status="Escolha o cliente e as pessoas responsáveis. Depois, responderá às perguntas por etapas."
      busy={ocupado}
      showProgress={false}
      toastMessage={toastMessage}
      onDismissToast={dismissToast}
      onClose={() => { dismissToast(); setAberto(false); setErro(""); setTentouAvancar(false); }}
      footer={<>
        <button className="min-h-11 text-sm font-semibold text-[#817773]" disabled={ocupado} onClick={() => { dismissToast(); setAberto(false); setTentouAvancar(false); }} type="button">Cancelar</button>
        <button className="min-h-11 rounded-full bg-[#510f1d] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50" onClick={criar} disabled={ocupado} type="button">{ocupado ? "A criar projecto…" : "Continuar"}</button>
      </>}
    >
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7">
        <p className="mb-4 text-sm leading-6 text-[#756d69]">Estes dados ajudam a identificar o projecto e quem acompanha a sua aprovação.</p>
        <p className="mb-4 text-[11px] text-[#817773]">Todos os campos são obrigatórios para continuar.</p>
        <div className="grid gap-3">
          <div><div className="flex items-center justify-between gap-2"><label className="text-sm font-semibold text-[#5e5552]" htmlFor="project-client">Para que cliente é este projecto? <span className="text-[#a33b4c]">*</span></label><button className="shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold text-[#762838] underline underline-offset-2" onClick={() => setAjudaAberta("cliente")} type="button">Como escolher?</button></div><select id="project-client" className={classeCliente} required aria-required="true" aria-invalid={tentouAvancar && !cliente} value={cliente} onChange={(e) => setCliente(e.target.value)}><option value="">Seleccionar cliente</option>{referencias.clientes.map((p) => <option value={p.id} key={p.id}>{p.nome}</option>)}</select></div>
          <div><div className="flex items-center justify-between gap-2"><label className="text-sm font-semibold text-[#5e5552]" htmlFor="project-manager">Quem vai gerir o projecto? <span className="text-[#a33b4c]">*</span></label><button className="shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold text-[#762838] underline underline-offset-2" onClick={() => setAjudaAberta("gestor")} type="button">Como escolher?</button></div><select id="project-manager" className={classeGestor} required aria-required="true" aria-invalid={tentouAvancar && !gestor} value={gestor} onChange={(e) => setGestor(e.target.value)} disabled={role !== "admin"}><option value="">Seleccionar gestor</option>{referencias.pessoas.filter((p) => p.papel === "manager" || p.papel === "admin").map((p) => <option value={p.id} key={p.id}>{p.nome}</option>)}</select></div>
          <div><div className="flex items-center justify-between gap-2"><label className="text-sm font-semibold text-[#5e5552]" htmlFor="project-approver">Quem poderá aprovar o projecto? <span className="text-[#a33b4c]">*</span></label><button className="shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold text-[#762838] underline underline-offset-2" onClick={() => setAjudaAberta("aprovador")} type="button">Como escolher?</button></div><select id="project-approver" className={classeAprovador} required aria-required="true" aria-invalid={tentouAvancar && !patrocinador} value={patrocinador} onChange={(e) => setPatrocinador(e.target.value)}><option value="">Seleccionar pessoa</option>{referencias.pessoas.map((p) => <option value={p.id} key={p.id}>{p.nome}</option>)}</select></div>
        </div>
        {erro ? <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p> : null}
      </div>
    </ProjectWizardDialog> : null}
    {ajudaAberta ? <AjudaSelecaoDialog campo={ajudaAberta} onClose={() => setAjudaAberta(null)} /> : null}
    <div className="mt-6 rounded-[22px] border border-[#eee9e6] bg-white p-5 sm:p-6">
      <h3 className="text-[16px] font-bold text-[#352d2e]">Projectos disponíveis</h3>
      {projectos.length ? <div className="mt-4 divide-y divide-[#f1edeb]">{projectos.map((p) => {
        const identificacao = typeof p.rascunho.identificacao === "object" && p.rascunho.identificacao !== null && "nome" in p.rascunho.identificacao ? p.rascunho.identificacao.nome : null;
        return <Link key={p.id} href={`/backoffice/projectos/${p.id}`} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div><p className="text-[11px] font-bold !text-[#8a5b38]">{p.codigo}</p><p className="mt-1 text-[13px] font-semibold !text-[#352d2e]">{typeof identificacao === "string" && identificacao.trim() ? identificacao : "Projecto sem nome"}</p></div>
          <span className="rounded-full bg-[#f7f3f1] px-3 py-1 text-[11px] font-semibold !text-[#756d69]">{p.estado === "rascunho" ? "Continuar rascunho" : estados[p.estado]}</span>
        </Link>;
      })}</div> : <p className="mt-4 rounded-xl bg-[#faf8f7] p-4 text-[12px] text-[#817773]">Ainda não há projectos disponíveis.</p>}
    </div>
  </section>;
}
