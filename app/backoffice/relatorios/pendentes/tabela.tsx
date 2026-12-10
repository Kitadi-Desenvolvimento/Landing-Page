"use client";

import { useState, useTransition } from "react";
import { encerrarPendente, type listarPendentes } from "../actions";
import { dataPT } from "../formato";
import { hojeLuanda } from "../../../lib/relatorios/validacao";
import { DateField } from "../../date-field";
import { PageIntro } from "../../ui";

type Pendentes = Awaited<ReturnType<typeof listarPendentes>>;
const causas: Record<string, string> = { dependencia_terceiros: "Dependência de terceiros", falta_recurso: "Falta de recurso", prioridade_mudou: "Prioridade mudou", esquecimento: "Esquecimento", outro: "Outro" };
const field = "min-h-10 rounded-xl border border-[#ded7d4] bg-white px-3 text-sm";
export default function PendentesTabela({ iniciais }: { iniciais: Pendentes }) {
  const [items, setItems] = useState(iniciais);
  const [colaborador, setColaborador] = useState("");
  const [causa, setCausa] = useState("");
  const [doFilter, setDoFilter] = useState("");
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, startTransition] = useTransition();
  const pessoas = [...new Map(items.map((p) => [p.colaborador_id, p.colaborador || "Nome não definido"])).entries()];
  const visiveis = items.filter((p) => (!colaborador || p.colaborador_id === colaborador) && (!causa || p.tipo_causa === causa) &&
    (!doFilter || p.precisa_do === (doFilter === "sim")) && (!inicio || (p.nova_data && p.nova_data >= inicio)) && (!fim || (p.nova_data && p.nova_data <= fim)));
  function encerrar(id: string) {
    if (!window.confirm("Encerrar este pendente?")) return;
    startTransition(async () => {
      try { await encerrarPendente(id); setItems((prev) => prev.filter((p) => p.top3_id !== id)); setErro(""); }
      catch (e) { setErro(e instanceof Error ? e.message : "Não foi possível encerrar o pendente."); }
    });
  }
  return <section>
    <PageIntro eyebrow="Direcção" title="Pendentes e atrasos" description="Acompanhe os compromissos por concluir. A vermelho: prazo ultrapassado ou três adiamentos." />
    {erro ? <p className="mt-3 text-sm text-red-700" role="alert">{erro}</p> : null}
    <div className="mt-5 flex flex-wrap gap-3 rounded-[20px] border border-[#eee9e6] bg-white p-4">
      <label className="text-sm">Colaborador <select className={field} value={colaborador} onChange={(e) => setColaborador(e.target.value)}><option value="">Todos</option>{pessoas.map(([id, nome]) => <option value={id ?? ""} key={id}>{nome}</option>)}</select></label>
      <label className="text-sm">Causa <select className={field} value={causa} onChange={(e) => setCausa(e.target.value)}><option value="">Todas</option>{Object.entries(causas).map(([v, n]) => <option value={v} key={v}>{n}</option>)}</select></label>
      <label className="text-sm">Precisa da DO <select className={field} value={doFilter} onChange={(e) => setDoFilter(e.target.value)}><option value="">Todos</option><option value="sim">Sim</option><option value="nao">Não</option></select></label>
      <label className="text-sm">De <DateField className={field} mode="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
      <label className="text-sm">Até <DateField className={field} mode="date" value={fim} onChange={(e) => setFim(e.target.value)} /></label>
    </div>
    <div className="mt-5 overflow-x-auto rounded-2xl border border-[#eee9e6] bg-white"><table className="w-full min-w-[1050px] text-left text-sm"><thead className="bg-[#faf8f7]"><tr>{["Colaborador", "Tarefa", "Estado", "Motivo", "Causa", "Nova data", "Adiada", "Precisa da DO", ""].map((h, i) => <th className="p-3" key={i}>{h}</th>)}</tr></thead><tbody>
      {visiveis.map((p) => <tr className={`border-t border-[#eee9e6] ${(p.vezes_adiada ?? 0) >= 3 || (p.nova_data && p.nova_data < hojeLuanda()) ? "bg-red-50 text-red-900" : ""}`} key={p.top3_id}>
        <td className="p-3">{p.colaborador || "Nome não definido"}</td><td className="p-3">{p.tarefa}</td><td className="p-3">{p.estado_final === "parcial" ? "Parcial" : "Não feito"}</td><td className="p-3">{p.motivo}</td><td className="p-3">{causas[p.tipo_causa ?? ""] ?? "—"}</td><td className="p-3">{dataPT(p.nova_data)}</td><td className="p-3">{p.vezes_adiada}</td><td className="p-3">{p.precisa_do ? `Sim${p.precisa_do_detalhe ? ` — ${p.precisa_do_detalhe}` : ""}` : "Não"}</td><td className="p-3"><button className="text-[#510f1d] underline disabled:opacity-50" disabled={ocupado || !p.top3_id} onClick={() => p.top3_id && encerrar(p.top3_id)}>Encerrar</button></td>
      </tr>)}
    </tbody></table></div>
    {!visiveis.length ? <p className="mt-4 text-sm">Não existem pendentes para os filtros seleccionados.</p> : null}
  </section>;
}
