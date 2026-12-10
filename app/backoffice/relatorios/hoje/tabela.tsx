"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "../../backoffice-shell";
import { DateField } from "../../date-field";
import { ScrollTable } from "../../scroll-table";
import type { listarHoje } from "../actions";
import { dataPT, horaLuanda } from "../formato";

type Pessoas = Awaited<ReturnType<typeof listarHoje>>;

const semaforos = [
  { cor: "vermelho", nome: "Vermelho", estilo: "bg-[#faeeee] text-[#a2474d]", ponto: "bg-[#b6525b]" },
  { cor: "amarelo", nome: "Amarelo", estilo: "bg-[#faf2e5] text-[#966a2e]", ponto: "bg-[#d19b45]" },
  { cor: "verde", nome: "Verde", estilo: "bg-[#edf5ef] text-[#52765e]", ponto: "bg-[#66836c]" },
] as const;

function Indicador({ label, value, note, icon, estilo }: { label: string; value: number; note: string; icon: string; estilo: string }) {
  return <article className="flex min-h-[150px] flex-col rounded-[20px] border border-[#eee9e6] bg-white p-5 shadow-[0_8px_24px_rgba(54,34,32,0.035)]">
    <div className="flex items-start justify-between gap-3">
      <p className="text-[12px] font-semibold leading-5 text-[#756d69]">{label}</p>
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${estilo}`}><Icon name={icon} /></span>
    </div>
    <p className="mt-3 text-[30px] font-bold leading-none tracking-[-0.04em] text-[#302829]">{value}</p>
    <p className="mt-2 text-[11px] leading-5 text-[#8e8581]">{note}</p>
  </article>;
}

export default function Hoje({ data, pessoas }: { data: string; pessoas: Pessoas }) {
  const [funcao, setFuncao] = useState("");
  const visiveis = pessoas.filter((p) => !funcao || p.funcao === funcao);
  const funcoes = [...new Set(pessoas.map((p) => p.funcao).filter(Boolean))].sort();
  const submetidos = visiveis.filter((p) => p.relatorio?.estado === "submetido");

  return <section className="min-w-0">
    <div className="relative overflow-hidden rounded-[24px] bg-[#510f1d] px-6 py-7 shadow-[0_12px_30px_rgba(81,15,29,0.12)] sm:px-8 sm:py-8">
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-32 size-72 rounded-full border border-white/10" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-36 right-14 size-72 rounded-full border border-white/10" />
      <div className="relative">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#e2bd72]">Direcção · Acompanhamento diário</p>
        <h2 className="mt-2 text-[27px] font-bold tracking-[-0.035em] text-white sm:text-[34px]">Relatórios de hoje</h2>
        <p className="mt-2 max-w-xl text-[13px] leading-6 text-white/80">Consulte as submissões e os rascunhos da equipa para a data seleccionada.</p>
        <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/90"><Icon name="calendar" /> {dataPT(data)} · Hora de Luanda</p>
      </div>
    </div>

    <div className="mt-5 flex flex-wrap items-end gap-4 rounded-[20px] border border-[#eee9e6] bg-white p-5">
      <form className="flex flex-wrap items-end gap-2" method="get">
        <label className="text-[11px] font-semibold text-[#5e5552]">Data
          <DateField className="mt-1.5 block min-h-10 rounded-xl border border-[#e9e3e0] bg-white px-3 text-[12px] text-[#302829]" mode="date" name="data" defaultValue={data} />
        </label>
        <button className="min-h-10 rounded-full bg-[#510f1d] px-5 text-[12px] font-semibold text-white transition hover:bg-[#6a1a2b]" type="submit">Filtrar</button>
      </form>
      <label className="text-[11px] font-semibold text-[#5e5552]">Função
        <select className="mt-1.5 block min-h-10 min-w-36 rounded-xl border border-[#e9e3e0] bg-white px-3 text-[12px] text-[#302829]" value={funcao} onChange={(e) => setFuncao(e.target.value)}>
          <option value="">Todas</option>{funcoes.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
      </label>
    </div>

    <div className="mt-7">
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#a8792f]">Em resumo</p>
      <h3 className="mt-2 text-[16px] font-bold tracking-[-0.02em] text-[#352d2e]">Submissões em números</h3>
      <p className="mt-1 text-[12px] leading-5 text-[#817773]">Acompanhamento da equipa para a data e função seleccionadas.</p>
    </div>
    <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-5">
      <Indicador label="Submetidos" value={submetidos.length} note="Na data seleccionada" icon="relatorios" estilo="bg-[#f7edef] text-[#762838]" />
      <Indicador label="Em falta" value={visiveis.length - submetidos.length} note="Inclui rascunhos" icon="pending" estilo="bg-[#f8f2ea] text-[#8a6232]" />
      {semaforos.map((item) => <Indicador key={item.cor} label={`Semáforo ${item.cor}`} value={submetidos.filter((p) => p.relatorio?.semaforo === item.cor).length} note="Relatórios submetidos" icon="relatorios" estilo={item.estilo} />)}
    </div>

    <section className="mt-5 min-w-0 rounded-[22px] border border-[#eee9e6] bg-white p-5 shadow-[0_8px_24px_rgba(54,34,32,0.035)] sm:p-6">
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#a8792f]">Equipa</p>
      <h3 className="mt-2 text-[16px] font-bold tracking-[-0.02em] text-[#352d2e]">Estado dos relatórios</h3>
      <p className="mt-1 text-[12px] leading-5 text-[#817773]">Consulte o estado de cada colaborador e abra os relatórios disponíveis.</p>
      {visiveis.length ? <div className="mt-4">
        <ScrollTable><table className="w-full min-w-[650px] text-left text-[12px]">
          <thead className="bg-[#faf8f7] text-[#817773]"><tr>{["Colaborador", "Função", "Estado", "Semáforo", "Hora"].map((h) => <th className="px-3 py-3 font-semibold" key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{visiveis.map((p) => {
            const estado = !p.relatorio ? "Não submetido" : p.relatorio.estado === "submetido" ? "Submetido" : "Rascunho";
            const semaforo = semaforos.find((item) => item.cor === p.relatorio?.semaforo);
            return <tr className="border-t border-[#f1edeb] text-[#625858]" key={p.user_id}>
              <td className="px-3 py-4 font-semibold text-[#352d2e]">{p.relatorio ? <Link className="!text-[#762838] hover:!text-[#510f1d] hover:underline" href={`/backoffice/relatorios/${p.relatorio.id}`}>{p.nome}</Link> : p.nome}</td>
              <td className="px-3 py-4">{p.funcao || "—"}</td>
              <td className="px-3 py-4"><span className={`inline-flex whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-semibold ${estado === "Submetido" ? "bg-[#edf5ef] text-[#52765e]" : estado === "Rascunho" ? "bg-[#faf2e5] text-[#8a6232]" : "bg-[#f6f2f0] text-[#817773]"}`}>{estado}</span></td>
              <td className="px-3 py-4">{semaforo ? <span className="inline-flex items-center gap-2"><span aria-hidden="true" className={`size-2 rounded-full ${semaforo.ponto}`} />{semaforo.nome}</span> : "—"}</td>
              <td className="px-3 py-4">{horaLuanda(p.relatorio?.submetido_em)}</td>
            </tr>;
          })}</tbody>
        </table></ScrollTable>
      </div> : <p className="mt-5 rounded-xl bg-[#faf8f7] px-4 py-4 text-[12px] text-[#817773]">Não há colaboradores para os filtros seleccionados.</p>}
    </section>
  </section>;
}
