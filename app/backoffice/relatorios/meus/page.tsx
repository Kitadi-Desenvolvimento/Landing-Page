import Link from "next/link";
import { listarMeus } from "../actions";
import { corSemaforo, dataPT } from "../formato";
import { hojeLuanda } from "../../../lib/relatorios/validacao";
import { PageIntro, SectionHeading } from "../../ui";

export default async function MeusRelatoriosPage() {
  const relatorios = await listarMeus();
  return <section>
    <PageIntro eyebrow="Relatórios diários" title="Os meus relatórios" description="Consulte os seus relatórios, retome o rascunho de hoje ou descarregue uma cópia em PDF." />
    <div className="mt-6 rounded-[22px] border border-[#eee9e6] bg-white p-5 sm:p-7">
      <SectionHeading title="Histórico" subtitle="Pode editar o seu relatório submetido durante o próprio dia." />
      <div className="mt-4 divide-y divide-[#f1edeb]">
        {relatorios.map((r) => <div className="flex flex-wrap items-center justify-between gap-3 py-4" key={r.id}>
          <div><p className="text-[13px] font-bold text-[#352d2e]">{dataPT(r.data)}</p><p className="mt-1 text-[11px] text-[#918783]">{r.estado === "submetido" ? "Submetido" : "Rascunho"} · {corSemaforo(r.semaforo)}</p></div>
          <div className="flex items-center gap-4">
            {r.estado === "rascunho" && r.data === hojeLuanda() ? <Link className="text-[11px] font-semibold text-[#8a5b38]" href="/backoffice/relatorios/novo">Continuar</Link> : null}
            {r.estado === "submetido" && r.data === hojeLuanda() ? <Link className="text-[11px] font-semibold text-[#8a5b38]" href="/backoffice/relatorios/novo">Editar relatório</Link> : null}
            <Link className="rounded-full border border-[#e9e3e0] px-4 py-2 text-[11px] font-semibold text-[#510f1d]" href={`/backoffice/relatorios/${r.id}`}>Ver PDF</Link>
          </div>
        </div>)}
      </div>
      {!relatorios.length ? <p className="mt-5 text-[12px] text-[#918783]">Ainda não existem relatórios.</p> : null}
    </div>
  </section>;
}
