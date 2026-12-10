import { carregarRelatorio } from "../actions";
import { corSemaforo, dataPT } from "../formato";
import CopiarResumo from "../copiar-resumo";
import { PageIntro, SectionHeading } from "../../ui";
import Link from "next/link";

const causas: Record<string, string> = {
  dependencia_terceiros: "Dependência de terceiros", falta_recurso: "Falta de recurso",
  prioridade_mudou: "Prioridade mudou", esquecimento: "Esquecimento", outro: "Outro",
};

export default async function RelatorioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await carregarRelatorio(id);
  const pdf = `/backoffice/relatorios/${r.id}/pdf`;
  return <section>
    <div className="flex flex-wrap items-end justify-between gap-4">
      <PageIntro eyebrow="Relatório diário" title={`Relatório de ${dataPT(r.data)}`} description={`${r.nome} · ${r.funcao || "Função não definida"} · ${r.estado === "submetido" ? "Submetido" : "Rascunho"} · ${corSemaforo(r.semaforo)} ${r.motivo ?? ""}`} />
      <div className="flex flex-wrap gap-2">
        {r.podeEditar ? <Link className="inline-flex min-h-10 items-center rounded-full border border-[#e9e3e0] bg-white px-5 text-[11px] font-semibold !text-[#510f1d]" href="/backoffice/relatorios/novo">Editar relatório</Link> : null}
        <a className="inline-flex min-h-10 items-center rounded-full border border-[#e9e3e0] bg-white px-5 text-[11px] font-semibold text-[#510f1d]" href={pdf} target="_blank" rel="noreferrer">Abrir PDF</a>
        <a className="inline-flex min-h-10 items-center rounded-full bg-[#510f1d] px-5 text-[11px] font-semibold !text-white" href={`${pdf}?download=1`}>Descarregar PDF</a>
      </div>
    </div>
    <div className="mt-6 rounded-[22px] border border-[#eee9e6] bg-white p-4 sm:p-6">
      <SectionHeading title="Pré-visualização do relatório" subtitle="Se o PDF não aparecer neste dispositivo, utilize «Abrir PDF» ou descarregue-o." />
      <iframe className="mt-4 h-[65vh] min-h-[420px] w-full rounded-xl border border-[#eee9e6] bg-[#f7f5f3]" src={pdf} title={`Pré-visualização em PDF do relatório de ${dataPT(r.data)}`} />
    </div>
    {r.dados.resumoTexto ? <div className="mt-5 rounded-[22px] border border-[#eee9e6] bg-white p-5 sm:p-6"><SectionHeading title="Resumo revisto" subtitle="Texto guardado pelo colaborador." /><pre className="mt-4 whitespace-pre-wrap break-words text-[12px] leading-6 text-[#625858]">{r.dados.resumoTexto}</pre><CopiarResumo texto={r.dados.resumoTexto} /></div> : null}
    <div className="mt-5 space-y-5 rounded-2xl border border-[#eee9e6] bg-white p-5 text-sm">
      <div><h2 className="font-bold">Pendentes de ontem</h2>{r.dados.pendentes.length ? r.dados.pendentes.map((p) => <div className="mt-2" key={p.id}><p>{p.tarefa} — {p.estado === "feito" ? "Feito" : p.estado === "parcial" ? "Parcial" : p.estado === "nao_feito" ? "Não feito" : "Por preencher"}</p>{p.estado === "parcial" || p.estado === "nao_feito" ? <p className="mt-1 text-[#766d69]">Motivo: {p.motivo || "—"} · Causa: {causas[p.tipoCausa] || "—"} · Nova data: {dataPT(p.novaData)} · Precisa da DO: {p.precisaDo === null ? "—" : p.precisaDo ? `Sim — ${p.precisaDoDetalhe}` : "Não"} · Continua no Top 3: {p.incluirTop3 ? "Sim" : "Não"}</p> : null}</div>) : <p className="mt-2">—</p>}</div>
      <div><h2 className="font-bold">Resultados do dia</h2>{r.dados.resultados.length ? r.dados.resultados.map((x, i) => <p className="mt-2" key={i}>{x.descricao}{x.valor ? ` — ${x.valor}` : ""}</p>) : <p className="mt-2">—</p>}</div>
      <div><h2 className="font-bold">Pendentes abertos</h2>{r.dados.abertos.length ? r.dados.abertos.map((x, i) => <p className="mt-2" key={i}>{x.tarefa} · {x.dono} · {dataPT(x.prazo)} · {x.proximoPasso}</p>) : <p className="mt-2">—</p>}</div>
      <div><h2 className="font-bold">Bloqueios e riscos</h2>{r.dados.bloqueios.length ? r.dados.bloqueios.map((x, i) => <p className="mt-2" key={i}>{x.descricao} · {x.urgencia} · {x.mitigacao} · Precisa da DO: {x.precisaDo === null ? "—" : x.precisaDo ? "Sim" : "Não"}</p>) : <p className="mt-2">—</p>}</div>
      <div><h2 className="font-bold">Top 3 de amanhã</h2>{r.dados.top3.length ? r.dados.top3.map((x, i) => <p className="mt-2" key={i}>{x.tarefa} — {x.resultadoEsperado}</p>) : <p className="mt-2">—</p>}</div>
    </div>
  </section>;
}
