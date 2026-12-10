import Link from "next/link";
import type { ReportPeriod } from "../../lib/objective-periods";
import { consolidarDashboard } from "../../lib/relatorios/dashboard";
import { hojeLuanda } from "../../lib/relatorios/validacao";
import { Icon } from "../backoffice-shell";
import { DateField } from "../date-field";
import { ScrollTable } from "../scroll-table";
import type { obterDashboard } from "./actions";
import { corSemaforo, dataPT, horaLuanda } from "./formato";

type Dados = Awaited<ReturnType<typeof obterDashboard>>;
const opcoes = [{ id: "day", label: "Dia" }, { id: "week", label: "Semana" }, { id: "month", label: "Mês" }] as const;

function fimInclusivo(data: string) {
  const fim = new Date(`${data}T00:00:00Z`);
  fim.setUTCDate(fim.getUTCDate() - 1);
  return fim.toISOString().slice(0, 10);
}

function CabecalhoSecao({ titulo, descricao, etiqueta }: { titulo: string; descricao: string; etiqueta?: string }) {
  return <div>
    {etiqueta ? <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#a8792f]">{etiqueta}</p> : null}
    <h3 className={`${etiqueta ? "mt-2" : ""} text-[16px] font-bold tracking-[-0.02em] text-[#352d2e]`}>{titulo}</h3>
    <p className="mt-1 text-[12px] leading-5 text-[#817773]">{descricao}</p>
  </div>;
}

function Indicador({ label, value, note, icon, tone }: { label: string; value: number; note: string; icon: string; tone: "wine" | "green" | "amber" | "red" }) {
  const styles = {
    wine: "bg-[#f7edef] text-[#762838]",
    green: "bg-[#edf5ef] text-[#52765e]",
    amber: "bg-[#faf2e5] text-[#966a2e]",
    red: "bg-[#faeeee] text-[#a2474d]",
  };
  return <article className="flex min-h-[150px] flex-col rounded-[20px] border border-[#eee9e6] bg-white p-5 shadow-[0_8px_24px_rgba(54,34,32,0.035)]">
    <div className="flex items-start justify-between gap-3">
      <p className="text-[12px] font-semibold leading-5 text-[#756d69]">{label}</p>
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${styles[tone]}`}><Icon name={icon} /></span>
    </div>
    <p className="mt-3 text-[30px] font-bold leading-none tracking-[-0.04em] text-[#302829]">{value}</p>
    <p className="mt-2 text-[11px] leading-5 text-[#8e8581]">{note}</p>
  </article>;
}

function ListaRegistos({ titulo, descricao, itens }: { titulo: string; descricao: string; itens: { id: string; titulo: string; detalhe: string; rodape: string; relatorioId: string }[] }) {
  return <section className="min-w-0 rounded-[22px] border border-[#eee9e6] bg-white p-5 shadow-[0_8px_24px_rgba(54,34,32,0.035)] sm:p-6">
    <div className="flex items-start justify-between gap-3">
      <CabecalhoSecao titulo={titulo} descricao={descricao} />
      <span className="rounded-full bg-[#f7f3f1] px-3 py-1 text-[11px] font-bold text-[#756d69]" aria-label={`${itens.length} ${itens.length === 1 ? "registo" : "registos"}`}>{itens.length}</span>
    </div>
    {itens.length ? <div className="mt-4 max-h-80 divide-y divide-[#f1edeb] overflow-auto">
      {itens.map((item) => <article key={item.id} className="py-4">
        <p className="break-words text-[13px] font-semibold leading-5 text-[#352d2e]">{item.titulo}</p>
        {item.detalhe ? <p className="mt-1 break-words text-[12px] leading-5 text-[#756d69]">{item.detalhe}</p> : null}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p className="text-[11px] text-[#918783]">{item.rodape}</p><Link className="text-[11px] font-bold !text-[#8a5b38] hover:!text-[#510f1d]" href={`/backoffice/relatorios/${item.relatorioId}`}>Ver relatório <span aria-hidden="true">→</span></Link></div>
      </article>)}
    </div> : <p className="mt-5 rounded-xl bg-[#faf8f7] px-4 py-4 text-[12px] text-[#817773]">Não há registos neste período.</p>}
  </section>;
}

export default function DashboardRelatorios({ data, periodo, dashboard }: { data: string; periodo: ReportPeriod; dashboard: Dados }) {
  const { range, relatorios, avaliacoes, pendentes, resultados, compromissos, bloqueios, abertos, perfis, activos } = dashboard;
  const resumo = consolidarDashboard(relatorios, avaliacoes, activos);
  const nomes = new Map(perfis.map((p) => [p.user_id, p]));
  const intervalo = periodo === "day" ? dataPT(range.fromDate) : `${dataPT(range.fromDate)} a ${dataPT(fimInclusivo(range.toDate))}`;
  const hoje = hojeLuanda();
  const rodape = (r: { data: string; colaborador_id: string }) => `${dataPT(r.data)} · ${nomes.get(r.colaborador_id)?.display_name || "Colaborador"}`;
  const ordenar = <T extends { relatorios: { data: string } }>(lista: T[]) => [...lista].sort((a, b) => b.relatorios.data.localeCompare(a.relatorios.data));

  return <div className="min-w-0">
    <div className="relative overflow-hidden rounded-[24px] bg-[#510f1d] px-6 py-7 shadow-[0_12px_30px_rgba(81,15,29,0.12)] sm:px-8 sm:py-8">
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-32 size-72 rounded-full border border-white/10" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-36 right-14 size-72 rounded-full border border-white/10" />
      <div className="relative flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#e2bd72]">Direcção · Visão executiva</p>
          <h2 className="mt-2 text-[27px] font-bold tracking-[-0.035em] text-white sm:text-[34px]">Relatórios diários</h2>
          <p className="mt-2 max-w-xl text-[13px] leading-6 text-white/80">Uma visão clara dos resultados, compromissos e assuntos que precisam da sua atenção.</p>
          <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/90"><Icon name="calendar" /> {intervalo} · Hora de Luanda</p>
        </div>
        <Link href="/backoffice/relatorios/novo" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-[12px] font-bold !text-[#510f1d] transition hover:bg-[#f8f2ed]"><span aria-hidden="true" className="text-lg leading-none">+</span> Novo relatório</Link>
      </div>
    </div>
    <div className="mt-5 flex flex-wrap items-end justify-between gap-4 rounded-[20px] border border-[#eee9e6] bg-white p-5">
      <div>
        <p className="mb-2 text-[11px] font-bold text-[#5e5552]">Analisar por</p>
        <nav aria-label="Período dos relatórios" className="inline-flex rounded-full bg-[#f6f2f0] p-1">
          {opcoes.map((opcao) => <Link key={opcao.id} aria-current={periodo === opcao.id ? "page" : undefined} href={`/backoffice/relatorios?periodo=${opcao.id}&data=${data}`} className={`rounded-full px-5 py-2 text-[12px] font-semibold ${periodo === opcao.id ? "bg-[#510f1d] !text-white" : "!text-[#716a69] hover:bg-white"}`}>{opcao.label}</Link>)}
        </nav>
      </div>
      <form className="flex flex-wrap items-end gap-2" method="get">
        <input type="hidden" name="periodo" value={periodo} />
        <label className="text-[11px] font-semibold text-[#5e5552]">Data de referência
          <DateField mode="date" name="data" defaultValue={data} required className="mt-1.5 block min-h-10 rounded-xl border border-[#e9e3e0] bg-white px-3 text-[12px] text-[#302829]" />
        </label>
        <button className="min-h-10 rounded-full border border-[#e9e3e0] px-5 text-[12px] font-semibold text-[#510f1d] transition hover:bg-[#faf6f4]" type="submit">Aplicar</button>
      </form>
    </div>
    <div className="mt-7 flex flex-wrap items-end justify-between gap-2">
      <CabecalhoSecao etiqueta="Em resumo" titulo="O período em números" descricao="Os principais pontos para acompanhar a actividade da equipa." />
    </div>
    <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
      <Indicador label="Relatórios submetidos" value={resumo.submetidos} note={`${resumo.pessoas} ${resumo.pessoas === 1 ? "pessoa" : "pessoas"} no período`} icon="relatorios" tone="wine" />
      <Indicador label="Compromissos cumpridos" value={resumo.feitos} note="Pendentes de ontem marcados como feitos" icon="objectives" tone="green" />
      <Indicador label="Compromissos não cumpridos" value={resumo.naoFeitos} note={`${resumo.parciais} ${resumo.parciais === 1 ? "parcialmente cumprido" : "parcialmente cumpridos"}`} icon="pending" tone="amber" />
      <Indicador label="Pendentes ainda abertos" value={pendentes.length} note="Registados no período; situação actual" icon="waitlist" tone="red" />
    </div>
    <div className="mt-5 grid gap-5 xl:grid-cols-[1fr_1.35fr]">
      <section className="min-w-0 rounded-[22px] border border-[#eee9e6] bg-white p-5 shadow-[0_8px_24px_rgba(54,34,32,0.035)] sm:p-6">
        <CabecalhoSecao etiqueta="Acompanhamento" titulo="Estado da equipa" descricao="Semáforos dos relatórios submetidos no período seleccionado." />
        <div className="mt-5 space-y-4">
          {[
            { cor: "verde", numero: resumo.verde, nome: "Verde", significado: "Cumpridos ou sem pendentes", fundo: "bg-[#66836c]" },
            { cor: "amarelo", numero: resumo.amarelo, nome: "Amarelo", significado: "Há pontos por concluir", fundo: "bg-[#d19b45]" },
            { cor: "vermelho", numero: resumo.vermelho, nome: "Vermelho", significado: "Exige atenção", fundo: "bg-[#b6525b]" },
          ].map((item) => <div key={item.cor}>
            <div className="flex items-center justify-between gap-3 text-[12px]">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold text-[#514846]"><span aria-hidden="true" className={`size-2 rounded-full ${item.fundo}`} />{item.nome}<span className="font-normal text-[#948a86]">· {item.significado}</span></p>
              <span className="font-bold text-[#352d2e]">{item.numero}</span>
            </div>
            <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#f1edeb]"><div className={`h-full rounded-full ${item.fundo}`} style={{ width: `${resumo.submetidos ? (item.numero / resumo.submetidos) * 100 : 0}%` }} /></div>
          </div>)}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#f1edeb] pt-5">
          <div className="rounded-xl bg-[#faf8f7] p-3"><p className="text-[19px] font-bold text-[#352d2e]">{resumo.rascunhos}</p><p className="mt-1 text-[11px] leading-4 text-[#817773]">Rascunhos no período</p></div>
          <div className="rounded-xl bg-[#faf8f7] p-3"><p className="text-[19px] font-bold text-[#352d2e]">{resumo.activosSemSubmissao}</p><p className="mt-1 text-[11px] leading-4 text-[#817773]">Activos sem submissão no período</p></div>
        </div>
        <p className="mt-3 text-[11px] leading-5 text-[#948a86]">A equipa activa reflecte o estado actual; não representa uma escala histórica de trabalho.</p>
      </section>
      <section className="min-w-0 rounded-[22px] border border-[#eee9e6] bg-white p-5 shadow-[0_8px_24px_rgba(54,34,32,0.035)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <CabecalhoSecao etiqueta="Prioridades" titulo="A precisar de atenção" descricao="Pendentes do período ainda abertos, ordenados por adiamentos." />
          <Link className="shrink-0 rounded-full border border-[#eee4df] px-4 py-2 text-[11px] font-bold !text-[#762838] hover:bg-[#faf6f4]" href="/backoffice/relatorios/pendentes">Ver todos <span aria-hidden="true">→</span></Link>
        </div>
        {pendentes.length ? <div className="mt-4 max-h-80 divide-y divide-[#f1edeb] overflow-auto">
          {pendentes.map((p) => <article className="flex flex-wrap items-start justify-between gap-3 py-4" key={p.top3_id}>
            <div className="min-w-[180px] flex-1"><p className="break-words text-[13px] font-semibold leading-5 text-[#352d2e]">{p.tarefa}</p><p className="mt-1 break-words text-[12px] leading-5 text-[#817773]">{p.colaborador || "Colaborador"} · {p.estado_final === "parcial" ? "Parcial" : "Não feito"}</p><p className="mt-1 break-words text-[11px] leading-5 text-[#948a86]">Motivo: {p.motivo || "Sem motivo"}</p></div>
            <div className="text-[11px] sm:text-right"><p className={`inline-flex rounded-full px-3 py-1 font-semibold ${p.vezes_adiada >= 3 || (p.nova_data && p.nova_data < hoje) ? "bg-[#faeeee] text-[#a53e49]" : "bg-[#f8f2ea] text-[#8a6232]"}`}>{p.vezes_adiada} {p.vezes_adiada === 1 ? "adiamento" : "adiamentos"}</p><p className="mt-2 text-[#817773]">Prazo: {dataPT(p.nova_data)}</p>{p.precisa_do ? <p className="mt-1 font-semibold text-[#a53e49]">Precisa da Direcção</p> : null}</div>
          </article>)}
        </div> : <p className="mt-5 rounded-xl bg-[#f4f8f4] px-4 py-4 text-[12px] leading-5 text-[#52765e]">Não há pendentes ainda abertos registados neste período.</p>}
      </section>
    </div>
    <section className="mt-5 min-w-0 rounded-[22px] border border-[#eee9e6] bg-white p-5 shadow-[0_8px_24px_rgba(54,34,32,0.035)] sm:p-6">
      <CabecalhoSecao etiqueta="Execução" titulo="Compromissos avaliados" descricao="O que foi cumprido, ficou parcial ou não foi feito, incluindo o motivo registado." />
      {avaliacoes.length ? <div className="mt-4"><ScrollTable><table className="w-full min-w-[700px] text-left text-[11px]">
        <thead className="bg-[#faf8f7] text-[#817773]"><tr>{["Data", "Colaborador", "Compromisso", "Estado", "Motivo / nova data", ""].map((h, i) => <th className="px-3 py-3 font-semibold" key={i}>{h}</th>)}</tr></thead>
        <tbody>{avaliacoes.map((p) => <tr className="border-t border-[#f1edeb] text-[#625858]" key={p.id}>
          <td className="px-3 py-3">{dataPT(p.relatorios.data)}</td><td className="px-3 py-3">{nomes.get(p.relatorios.colaborador_id)?.display_name || "Colaborador"}</td><td className="px-3 py-3 font-semibold text-[#352d2e]">{p.tarefas_top3.tarefa}</td>
          <td className="px-3 py-3"><span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 font-semibold ${p.estado === "feito" ? "bg-[#edf5ef] text-[#52765e]" : p.estado === "parcial" ? "bg-[#faf2e5] text-[#8a6232]" : p.estado === "nao_feito" ? "bg-[#faeeee] text-[#a53e49]" : "bg-[#f6f2f0] text-[#817773]"}`}>{p.estado === "feito" ? "Feito" : p.estado === "parcial" ? "Parcial" : p.estado === "nao_feito" ? "Não feito" : "—"}</span></td>
          <td className="px-3 py-3">{p.motivo || "—"}{p.nova_data ? ` · ${dataPT(p.nova_data)}` : ""}</td>
          <td className="px-3 py-3"><Link className="whitespace-nowrap font-bold !text-[#8a5b38] hover:!text-[#510f1d]" href={`/backoffice/relatorios/${p.relatorios.id}`}>Ver relatório →</Link></td>
        </tr>)}</tbody>
      </table></ScrollTable></div> : <p className="mt-5 rounded-xl bg-[#faf8f7] px-4 py-4 text-[12px] text-[#817773]">Não há compromissos avaliados neste período.</p>}
    </section>
    <div className="mt-7"><CabecalhoSecao etiqueta="Detalhe" titulo="O que a equipa registou" descricao="Explore os resultados, as próximas prioridades e os riscos comunicados nos relatórios." /></div>
    <div className="mt-4 grid gap-5 xl:grid-cols-2">
      <ListaRegistos titulo="Resultados registados" descricao="Resultados registados nos relatórios submetidos no período." itens={ordenar(resultados).map((r) => ({ id: r.id, titulo: r.descricao, detalhe: r.valor ? `Valor: ${r.valor}` : "", rodape: rodape(r.relatorios), relatorioId: r.relatorios.id }))} />
      <ListaRegistos titulo="Top 3 registados" descricao="Prioridades para o dia seguinte indicadas nos relatórios do período." itens={ordenar(compromissos).map((r) => ({ id: r.id, titulo: r.tarefa, detalhe: `Resultado esperado: ${r.resultado_esperado}`, rodape: rodape(r.relatorios), relatorioId: r.relatorios.id }))} />
      <ListaRegistos titulo="Bloqueios e riscos" descricao="Bloqueios registados nos relatórios do período." itens={ordenar(bloqueios).map((r) => ({ id: r.id, titulo: r.descricao, detalhe: `Urgência: ${r.urgencia === "media" ? "Média" : r.urgencia === "alta" ? "Alta" : r.urgencia === "baixa" ? "Baixa" : "—"} · Mitigação: ${r.mitigacao} · Precisa da DO: ${r.precisa_do === null ? "—" : r.precisa_do ? "Sim" : "Não"}`, rodape: rodape(r.relatorios), relatorioId: r.relatorios.id }))} />
      <ListaRegistos titulo="Pendentes abertos declarados" descricao="Itens declarados no relatório; podem não reflectir o estado actual." itens={ordenar(abertos).map((r) => ({ id: r.id, titulo: r.tarefa, detalhe: `Dono: ${r.dono} · Prazo: ${dataPT(r.prazo)} · Próximo passo: ${r.proximo_passo}`, rodape: rodape(r.relatorios), relatorioId: r.relatorios.id }))} />
    </div>
    <section className="mt-5 min-w-0 rounded-[22px] border border-[#eee9e6] bg-white p-5 shadow-[0_8px_24px_rgba(54,34,32,0.035)] sm:p-6">
      <CabecalhoSecao etiqueta="Documentos" titulo="Relatórios do período" descricao="Abra um relatório para o pré-visualizar e descarregar em PDF." />
      {relatorios.length ? <div className="mt-4"><ScrollTable><table className="w-full min-w-[690px] text-left text-[11px]">
        <thead className="bg-[#faf8f7] text-[#817773]"><tr>{["Data", "Colaborador", "Função", "Estado", "Semáforo", "Submetido", ""].map((h, i) => <th className="px-3 py-3 font-semibold" key={i}>{h}</th>)}</tr></thead>
        <tbody>{relatorios.map((r) => { const perfil = nomes.get(r.colaborador_id); return <tr className="border-t border-[#f1edeb] text-[#625858]" key={r.id}>
          <td className="px-3 py-3">{dataPT(r.data)}</td><td className="px-3 py-3 font-semibold text-[#352d2e]">{perfil?.display_name || "Colaborador"}</td><td className="px-3 py-3">{perfil?.funcao || "—"}</td>
          <td className="px-3 py-3"><span className={`rounded-full px-2 py-1 font-semibold ${r.estado === "submetido" ? "bg-[#edf4ee] text-[#52765e]" : "bg-[#f8f1e4] text-[#8a6232]"}`}>{r.estado === "submetido" ? "Submetido" : "Rascunho"}</span></td>
          <td className="px-3 py-3" title={r.semaforo_motivo ?? ""}>{corSemaforo(r.semaforo)}</td><td className="px-3 py-3">{horaLuanda(r.submetido_em)}</td>
          <td className="px-3 py-3"><Link className="whitespace-nowrap font-bold !text-[#8a5b38] hover:!text-[#510f1d]" href={`/backoffice/relatorios/${r.id}`}>Ver PDF →</Link></td>
        </tr>; })}</tbody>
      </table></ScrollTable></div> : <p className="mt-5 rounded-xl bg-[#faf8f7] px-4 py-4 text-[12px] text-[#817773]">Ainda não há relatórios neste período.</p>}
    </section>
  </div>;
}
