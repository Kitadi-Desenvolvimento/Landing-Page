"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatKzInput } from "../../lib/money";
import { eliminarOrcamento, duplicarOrcamento, eliminarRascunhoOrcamento } from "./actions";

type Dados = Awaited<ReturnType<typeof import("./actions").listarOrcamentos>>;
type Orcamento = Dados["orcamentos"][number];

const classeBotao = "inline-flex min-h-10 items-center justify-center rounded-xl border border-[#e9e1dd] bg-white px-4 text-[12px] font-semibold text-[#5b1b2a] transition hover:bg-[#fbf8f6]";
const classeLink = "text-[12px] font-semibold text-[#701d30] hover:underline";

function dinheiro(centimos: number) {
  return `${formatKzInput(centimos)} Kz`;
}

function data(valor: string) {
  const parsed = new Date(valor);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("pt-AO", { dateStyle: "medium", timeZone: "Africa/Luanda" });
}

export default function OrcamentacaoLista({ dados }: { dados: Dados }) {
  const router = useRouter();
  const [pesquisa, setPesquisa] = useState("");
  const [estado, setEstado] = useState("todos");
  const [projecto, setProjecto] = useState("todos");
  const [ordenar, setOrdenar] = useState("data");
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");
  const [erro, setErro] = useState("");
  const [pendente, startTransition] = useTransition();
  const filtered = useMemo(() => {
    const termo = pesquisa.trim().toLocaleLowerCase("pt");
    const rows = dados.orcamentos.filter((item) => {
      const texto = [item.codigo, item.nome, item.cliente_nome, item.projecto_nome ?? ""].join(" ").toLocaleLowerCase("pt");
      return (!termo || texto.includes(termo))
        && (estado === "todos" || item.estado === estado)
        && (projecto === "todos" || (projecto === "sem_projecto" ? !item.projecto_id : item.projecto_id === projecto))
        && (!dataInicio || item.criado_em.slice(0, 10) >= dataInicio)
        && (!dataFim || item.criado_em.slice(0, 10) <= dataFim);
    });
    return rows.sort((a, b) => ordenar === "valor"
      ? b.valor_total_centimos - a.valor_total_centimos
      : b.criado_em.localeCompare(a.criado_em));
  }, [dados.orcamentos, pesquisa, estado, projecto, ordenar, dataInicio, dataFim]);
  const total = dados.orcamentos.reduce((sum, item) => sum + item.valor_total_centimos, 0);
  const emElaboracao = dados.orcamentos.filter((item) => item.estado === "em_elaboracao").length;
  const finalizados = dados.orcamentos.filter((item) => item.estado === "finalizado").length;

  function copiar(item: Orcamento) {
    setErro("");
    startTransition(async () => {
      try {
        const id = await duplicarOrcamento(item.id);
        router.push(`/backoffice/orcamentacao/${id}`);
      } catch (error) {
        setErro(error instanceof Error ? error.message : "Não foi possível duplicar o orçamento.");
      }
    });
  }

  function apagar(item: Orcamento) {
    if (!window.confirm(`Eliminar o orçamento ${item.codigo}? Esta acção não pode ser anulada.`)) return;
    setErro("");
    startTransition(async () => {
      try {
        await eliminarOrcamento(item.id);
        router.refresh();
      } catch (error) {
        setErro(error instanceof Error ? error.message : "Não foi possível eliminar o orçamento.");
      }
    });
  }

  function apagarRascunho(item: Dados["rascunhos"][number]) {
    if (!window.confirm("Eliminar este rascunho? Esta acção não pode ser anulada.")) return;
    setErro("");
    startTransition(async () => {
      try {
        await eliminarRascunhoOrcamento(item.id, item.revisao);
        router.refresh();
      } catch (error) {
        setErro(error instanceof Error ? error.message : "Não foi possível eliminar o rascunho.");
      }
    });
  }

  return (
    <div className="space-y-7">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#a8792f]">Planeamento de custos</p>
          <h2 className="mt-2 text-2xl font-bold text-[#302829]">Orçamentação</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#766d69]">Crie, organize e partilhe orçamentos com ou sem ligação a um projecto.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className={classeBotao} href="/backoffice/orcamentacao/configuracoes">Catálogo e regras fiscais</Link>
          <Link className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#510f1d] px-4 text-[12px] font-semibold text-white transition hover:bg-[#6e1d30]" href="/backoffice/orcamentacao/novo">Novo orçamento</Link>
        </div>
      </header>

      <section aria-label="Resumo de orçamentos" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Resumo rotulo="Total de orçamentos" valor={String(dados.orcamentos.length)} />
        <Resumo rotulo="Em elaboração" valor={String(emElaboracao)} />
        <Resumo rotulo="Finalizados" valor={String(finalizados)} />
        <Resumo rotulo="Valor total orçamentado" valor={dinheiro(total)} />
      </section>

      {erro ? <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{erro}</p> : null}

      {dados.rascunhos.length ? <section className="rounded-2xl border border-[#ece5e1] bg-white p-5 shadow-sm">
        <h3 className="text-lg font-bold text-[#37292c]">Rascunhos por concluir</h3>
        <p className="mt-1 text-xs text-[#817671]">Continue a preencher os seus orçamentos guardados automaticamente.</p>
        <div className="mt-4 space-y-3">{dados.rascunhos.map((item) => <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#eee8e5] p-4" key={item.id}>
          <div><p className="text-sm font-semibold text-[#3d3332]">{item.dados.nome.trim() || "Orçamento sem nome"}</p><p className="mt-1 text-xs text-[#817671]">Actualizado em {data(item.actualizado_em)}</p></div>
          <div className="flex gap-4"><Link className={classeLink} href={`/backoffice/orcamentacao/novo?rascunho=${item.id}`}>Continuar</Link><button className="text-xs font-semibold text-red-700 disabled:opacity-50" disabled={pendente} onClick={() => apagarRascunho(item)} type="button">Eliminar</button></div>
        </div>)}</div>
      </section> : null}

      <section className="overflow-hidden rounded-2xl border border-[#ece5e1] bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-[#f0ebe8] p-4 lg:flex-row lg:items-center">
          <input aria-label="Pesquisar orçamento" className="min-h-10 min-w-0 flex-1 rounded-xl border border-[#e8e1de] px-3 text-sm outline-none focus:border-[#8c3447]" onChange={(event) => setPesquisa(event.target.value)} placeholder="Pesquisar por código, nome, cliente ou projecto" value={pesquisa} />
          <select aria-label="Filtrar por estado" className="min-h-10 rounded-xl border border-[#e8e1de] bg-white px-3 text-sm" onChange={(event) => setEstado(event.target.value)} value={estado}>
            <option value="todos">Todos os estados</option><option value="em_elaboracao">Em elaboração</option><option value="finalizado">Finalizados</option>
          </select>
          <select aria-label="Filtrar por projecto" className="min-h-10 rounded-xl border border-[#e8e1de] bg-white px-3 text-sm" onChange={(event) => setProjecto(event.target.value)} value={projecto}>
            <option value="todos">Todos os projectos</option><option value="sem_projecto">Sem projecto associado</option>
            {dados.opcoes.projectos.map((item) => <option key={item.id} value={item.id}>{item.codigo} · {item.nome}</option>)}
          </select>
          <select aria-label="Ordenar orçamentos" className="min-h-10 rounded-xl border border-[#e8e1de] bg-white px-3 text-sm" onChange={(event) => setOrdenar(event.target.value)} value={ordenar}>
            <option value="data">Mais recentes</option><option value="valor">Maior valor</option>
          </select>
          <label className="flex items-center gap-2 text-[11px] text-[#766d69]">De<input aria-label="Data inicial" className="min-h-10 rounded-xl border border-[#e8e1de] px-2 text-xs" onChange={(event) => setDataInicio(event.target.value)} type="date" value={dataInicio} /></label>
          <label className="flex items-center gap-2 text-[11px] text-[#766d69]">Até<input aria-label="Data final" className="min-h-10 rounded-xl border border-[#e8e1de] px-2 text-xs" onChange={(event) => setDataFim(event.target.value)} type="date" value={dataFim} /></label>
        </div>

        {filtered.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-[#faf8f7] text-[10px] uppercase tracking-[0.1em] text-[#897e79]">
                <tr>{["Código e nome", "Cliente", "Projecto", "Data", "Responsável", "Valor total", "Estado", "Acções"].map((item) => <th className="px-4 py-3 font-bold" key={item}>{item}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[#f1ece9]">
                {filtered.map((item) => <tr className="align-top" key={item.id}>
                  <td className="px-4 py-4"><Link className="font-bold text-[#571626] hover:underline" href={`/backoffice/orcamentacao/${item.id}`}>{item.codigo}</Link><p className="mt-1 max-w-[220px] truncate text-xs text-[#766d69]">{item.nome}</p>{dados.orcamentosComRascunho.includes(item.id) ? <p className="mt-1 text-xs font-semibold text-[#94600d]">Alterações por continuar</p> : null}</td>
                  <td className="px-4 py-4 text-xs text-[#514a47]">{item.cliente_nome}</td>
                  <td className="px-4 py-4 text-xs text-[#514a47]">{item.projecto_codigo ? <><strong>{item.projecto_codigo}</strong><br />{item.projecto_nome}</> : "Sem projecto"}</td>
                  <td className="px-4 py-4 text-xs text-[#514a47]">{data(item.criado_em)}</td>
                  <td className="px-4 py-4 text-xs text-[#514a47]">{dados.opcoes.responsaveis.find((pessoa) => pessoa.id === item.responsavel_id)?.nome || "Utilizador do Backoffice"}</td>
                  <td className="whitespace-nowrap px-4 py-4 text-xs font-bold text-[#302829]">{dinheiro(item.valor_total_centimos)}</td>
                  <td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${item.estado === "finalizado" ? "bg-[#edf4ed] text-[#42684a]" : "bg-[#fff4e5] text-[#94600d]"}`}>{item.estado === "finalizado" ? "Finalizado" : "Em elaboração"}</span></td>
                  <td className="px-4 py-4"><div className="flex flex-wrap gap-x-3 gap-y-2">
                    <Link className={classeLink} href={`/backoffice/orcamentacao/${item.id}`}>Consultar / editar</Link>
                    <Link className={classeLink} href={`/api/backoffice/orcamentacao/${item.id}/pdf`}>PDF</Link>
                    <Link className={classeLink} href={`/api/backoffice/orcamentacao/${item.id}/excel`}>Excel</Link>
                    <button className={`${classeLink} disabled:opacity-50`} disabled={pendente} onClick={() => copiar(item)} type="button">Duplicar</button>
                    <button className="text-[12px] font-semibold text-red-700 hover:underline disabled:opacity-50" disabled={pendente} onClick={() => apagar(item)} type="button">Eliminar</button>
                  </div></td>
                </tr>)}
              </tbody>
            </table>
          </div>
        ) : <div className="px-6 py-14 text-center"><p className="font-semibold text-[#514a47]">Ainda não há orçamentos para mostrar.</p><p className="mt-2 text-sm text-[#887d78]">Crie um orçamento independente ou associe-o a um projecto existente.</p></div>}
      </section>
    </div>
  );
}

function Resumo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return <article className="rounded-2xl border border-[#ece5e1] bg-white p-5 shadow-sm"><p className="text-xs font-medium text-[#857a75]">{rotulo}</p><p className="mt-3 text-xl font-bold text-[#3d2c2f]">{valor}</p></article>;
}
