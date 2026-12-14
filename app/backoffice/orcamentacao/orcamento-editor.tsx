"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import { formatKzInput, parseKzMinorUnits } from "../../lib/money";
import {
  calcularDisponivelFinanceiro,
  calcularOrcamento,
  calcularValorPercentual,
  categoriasOrcamento,
  nomesCategoriasOrcamento,
  parseQuantidadeEscalada,
  parsePercentagemEscalada,
  type CategoriaOrcamento,
} from "../../lib/orcamentacao/calculos";
import { etapasOrcamento, type RascunhoOrcamento } from "../../lib/orcamentacao/rascunho";
import useWizardToast from "../projectos/use-wizard-toast";
import {
  dadosEditarOrcamento,
  dadosNovoOrcamento,
  duplicarOrcamento,
  eliminarOrcamento,
  guardarOrcamento,
  guardarRascunhoOrcamento,
  mudarEstadoOrcamento,
} from "./actions";

type DadosNovo = Awaited<ReturnType<typeof dadosNovoOrcamento>>;
type DadosExistente = Awaited<ReturnType<typeof dadosEditarOrcamento>>;
type EditorDados = DadosNovo & { orcamento?: DadosExistente["orcamento"] };
type ItemDraft = { key: string; categoria: CategoriaOrcamento; descricao: string; precoUnitario: string; quantidade: string; catalogoId: string };
const field = "mt-1 min-h-10 w-full rounded-xl border border-[#e6dedb] bg-white px-3 text-sm outline-none focus:border-[#8c3447] disabled:bg-[#f8f6f5]";
const button = "inline-flex min-h-10 items-center justify-center rounded-xl bg-[#510f1d] px-4 text-xs font-semibold text-white transition hover:bg-[#6e1d30] disabled:cursor-not-allowed disabled:opacity-50";
const buttonSecondary = "inline-flex min-h-10 items-center justify-center rounded-xl border border-[#e9e1dd] bg-white px-4 text-xs font-semibold text-[#5b1b2a] transition hover:bg-[#fbf8f6] disabled:cursor-not-allowed disabled:opacity-50";
const label = "block text-xs font-semibold text-[#514a47]";

function dinheiro(centimos: number) {
  return `${formatKzInput(centimos)} Kz`;
}

function valorCentimos(texto: string) {
  const parsed = parseKzMinorUnits(texto);
  return parsed !== null && parsed >= 0 ? parsed : null;
}

function novaLinha(categoria: CategoriaOrcamento, index: number): ItemDraft {
  return { key: `item-${index}`, categoria, descricao: "", precoUnitario: "", quantidade: "", catalogoId: "" };
}

function itemVazio(item: ItemDraft) {
  return !item.descricao.trim() && !item.precoUnitario.trim() && !item.quantidade.trim() && !item.catalogoId;
}

function dataEvento(value: string | null) {
  return value ?? "";
}

export default function OrcamentoEditor({ dados }: { dados: EditorDados }) {
  const router = useRouter();
  const original = dados.orcamento;
  const inicial = dados.rascunho?.dados;
  const [nome, setNome] = useState(inicial?.nome ?? original?.nome ?? "");
  const [clienteId, setClienteId] = useState(inicial?.clienteId ?? original?.cliente_id ?? "");
  const [projectoId, setProjectoId] = useState(inicial?.projectoId ?? original?.projecto_id ?? "");
  const [descricao, setDescricao] = useState(inicial?.descricao ?? original?.descricao ?? "");
  const [evento, setEvento] = useState(inicial?.dataEvento ?? dataEvento(original?.data_evento ?? null));
  const [percentagem, setPercentagem] = useState(inicial?.percentagemDespesasExtras ?? original?.percentagem_despesas_extras ?? "0");
  const [observacoes, setObservacoes] = useState(inicial?.observacoes ?? original?.observacoes ?? "");
  const [itens, setItens] = useState<ItemDraft[]>(() => inicial?.itens ?? original?.itens.map((item, index) => ({ ...item, key: `item-${index}` })) ?? []);
  const [regrasSeleccionadas, setRegrasSeleccionadas] = useState<string[]>(() => inicial?.regrasFiscais ?? [...new Set(
    original?.componentes.flatMap((componente) => componente.impostos.map((imposto) => imposto.regraId).filter(Boolean)) ?? [],
  )]);
  const [etapa, setEtapa] = useState(inicial?.etapa ?? 0);
  const [validacaoTentada, setValidacaoTentada] = useState(false);
  const { message: toastMessage, show: showToast, dismiss: dismissToast } = useWizardToast();
  const [erro, setErro] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [estadoRascunho, setEstadoRascunho] = useState(inicial ? "Rascunho guardado." : "As alterações serão guardadas automaticamente.");
  const [pendente, startTransition] = useTransition();
  const rascunhoId = useRef(dados.rascunho?.id ?? "");
  const revisao = useRef(dados.rascunho?.revisao ?? 0);
  const fila = useRef<Promise<void>>(Promise.resolve());
  const gravacoesPendentes = useRef(0);
  const montado = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dadosActuais: RascunhoOrcamento = { nome, clienteId, projectoId, descricao, dataEvento: evento, percentagemDespesasExtras: percentagem, observacoes, regrasFiscais: regrasSeleccionadas, itens, etapa };
  const snapshot = JSON.stringify(dadosActuais);
  const actual = useRef(snapshot);
  actual.current = snapshot;
  const guardado = useRef(snapshot);
  const flushRef = useRef<(forcar?: boolean) => Promise<void>>(async () => {});

  function flush(forcar = false) {
    if (timer.current) clearTimeout(timer.current);
    gravacoesPendentes.current++;
    const gravacao = fila.current.then(async () => {
      while (actual.current !== guardado.current || (forcar && revisao.current === 0)) {
        const conteudo = actual.current;
        if (!rascunhoId.current) rascunhoId.current = crypto.randomUUID();
        if (montado.current) setEstadoRascunho("A guardar rascunho…");
        revisao.current = await guardarRascunhoOrcamento(rascunhoId.current, original?.id ?? null, revisao.current, JSON.parse(conteudo));
        guardado.current = conteudo;
        if (montado.current && !original && window.location.pathname === "/backoffice/orcamentacao/novo" && !new URLSearchParams(window.location.search).has("rascunho")) {
          window.history.replaceState(window.history.state, "", `/backoffice/orcamentacao/novo?rascunho=${rascunhoId.current}`);
        }
      }
      if (montado.current) {
        setEstadoRascunho("Rascunho guardado.");
        setErro("");
      }
    });
    const concluida = gravacao.finally(() => { gravacoesPendentes.current--; });
    fila.current = concluida.then(() => undefined, () => undefined);
    return concluida;
  }
  flushRef.current = flush;

  useEffect(() => {
    if (snapshot === guardado.current) return;
    timer.current = setTimeout(() => {
      void flushRef.current().catch((reason: unknown) => {
        setEstadoRascunho("Não foi possível guardar o rascunho.");
        setErro(reason instanceof Error ? reason.message : "Não foi possível guardar o rascunho.");
      });
    }, 800);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [snapshot]);

  useEffect(() => {
    montado.current = true;
    const avisar = (event: BeforeUnloadEvent) => {
      if (actual.current !== guardado.current || gravacoesPendentes.current > 0) event.preventDefault();
    };
    const navegar = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target || link.hasAttribute("download") ||
        (actual.current === guardado.current && gravacoesPendentes.current === 0)) return;
      event.preventDefault();
      event.stopPropagation();
      void flushRef.current().then(() => window.location.assign(link.href)).catch((reason: unknown) => {
        setEstadoRascunho("Não foi possível guardar o rascunho.");
        setErro(reason instanceof Error ? reason.message : "Não foi possível guardar o rascunho.");
      });
    };
    window.addEventListener("beforeunload", avisar);
    document.addEventListener("click", navegar, true);
    return () => {
      montado.current = false;
      window.removeEventListener("beforeunload", avisar);
      document.removeEventListener("click", navegar, true);
      if (actual.current !== guardado.current) {
        void flushRef.current().catch((reason: unknown) => console.error("[orcamentacao] rascunho não guardado", reason));
      }
    };
  }, []);

  const operacao = useMemo(() => {
    try {
      const preenchidos = itens.filter((item) => !itemVazio(item));
      const parsed = preenchidos.map((item) => {
        const preco = valorCentimos(item.precoUnitario);
        const quantidade = parseQuantidadeEscalada(item.quantidade);
        if (preco === null || quantidade === null) throw new RangeError("Preencha preço e quantidade válidos em cada item.");
        return { categoria: item.categoria, precoUnitarioCentimos: preco, quantidade: item.quantidade };
      });
      return { resumo: calcularOrcamento(parsed, percentagem), erro: "" };
    } catch (reason) {
      return { resumo: null, erro: reason instanceof Error ? reason.message : "Não foi possível calcular este orçamento." };
    }
  }, [itens, percentagem]);

  function payload(draft: RascunhoOrcamento) {
    return {
      nome: draft.nome,
      clienteId: draft.clienteId,
      projectoId: draft.projectoId,
      descricao: draft.descricao,
      dataEvento: draft.dataEvento,
      percentagemDespesasExtras: draft.percentagemDespesasExtras,
      observacoes: draft.observacoes,
      regrasFiscais: draft.regrasFiscais,
      itens: draft.itens.filter((item) => !itemVazio(item)).map(({ categoria, descricao: itemDescricao, precoUnitario, quantidade, catalogoId }) => ({
        categoria, descricao: itemDescricao, precoUnitario, quantidade, catalogoId,
      })),
    };
  }

  function validarEtapa(passo: number) {
    if (passo === 0) return !!nome.trim() && !!clienteId;
    if (passo === 1) return parsePercentagemEscalada(percentagem) !== null && itens.every((item) =>
      !!item.descricao.trim() && valorCentimos(item.precoUnitario) !== null && parseQuantidadeEscalada(item.quantidade) !== null);
    return true;
  }

  function validarAte(passo: number) {
    for (let index = 0; index <= passo; index++) {
      if (!validarEtapa(index)) {
        setEtapa(index);
        setValidacaoTentada(true);
        showToast("Preencha os campos obrigatórios assinalados ou corrija os valores inválidos antes de avançar.");
        return false;
      }
    }
    setValidacaoTentada(false);
    dismissToast();
    return true;
  }

  async function concluirGuardado() {
    await flush(true);
    const id = await guardarOrcamento(original?.id ?? null, payload(JSON.parse(actual.current)), { id: rascunhoId.current, revisao: revisao.current });
    rascunhoId.current = "";
    revisao.current = 0;
    guardado.current = actual.current;
    return id;
  }

  function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validarAte(etapasOrcamento.length - 1)) return;
    setErro(""); setMensagem("");
    startTransition(async () => {
      try {
        const id = await concluirGuardado();
        setMensagem("Orçamento guardado com sucesso.");
        if (!original) router.push(`/backoffice/orcamentacao/${id}`);
        else router.refresh();
      } catch (reason) {
        setErro(reason instanceof Error ? reason.message : "Não foi possível guardar o orçamento.");
      }
    });
  }

  function alterarEstado() {
    if (!original) return;
    if (!validarAte(etapasOrcamento.length - 1)) return;
    const novoEstado = original.estado === "finalizado" ? "em_elaboracao" : "finalizado";
    setErro(""); setMensagem("");
    startTransition(async () => {
      try {
        await concluirGuardado();
        await mudarEstadoOrcamento(original.id, novoEstado);
        router.refresh();
      } catch (reason) {
        setErro(reason instanceof Error ? reason.message : "Não foi possível actualizar o estado.");
      }
    });
  }

  function duplicar() {
    if (!original) return;
    setErro("");
    startTransition(async () => {
      try {
        await flush();
        const id = await duplicarOrcamento(original.id);
        router.push(`/backoffice/orcamentacao/${id}`);
      } catch (reason) {
        setErro(reason instanceof Error ? reason.message : "Não foi possível duplicar o orçamento.");
      }
    });
  }

  function eliminar() {
    if (!original || !window.confirm(`Eliminar ${original.codigo}? Esta acção não pode ser anulada.`)) return;
    setErro("");
    startTransition(async () => {
      try {
        await flush();
        await eliminarOrcamento(original.id);
        router.push("/backoffice/orcamentacao");
      } catch (reason) {
        setErro(reason instanceof Error ? reason.message : "Não foi possível eliminar o orçamento.");
      }
    });
  }

  function alterarItem(key: string, changes: Partial<ItemDraft>) {
    setItens((current) => current.map((item) => item.key === key ? { ...item, ...changes } : item));
  }

  function seguinte() {
    if (!validarAte(etapa)) return;
    setEtapa((actualEtapa) => Math.min(actualEtapa + 1, etapasOrcamento.length - 1));
  }

  function guardarESair() {
    setErro("");
    startTransition(async () => {
      try {
        await flush();
        router.push("/backoffice/orcamentacao");
      } catch (reason) {
        setEstadoRascunho("Não foi possível guardar o rascunho.");
        setErro(reason instanceof Error ? reason.message : "Não foi possível guardar o rascunho.");
      }
    });
  }

  function escolherCatalogo(item: ItemDraft, catalogId: string) {
    const entry = dados.catalogo.find((catalog) => catalog.id === catalogId);
    if (!entry) {
      alterarItem(item.key, { catalogoId: "" });
      return;
    }
    alterarItem(item.key, {
      catalogoId: entry.id,
      descricao: entry.nome,
      precoUnitario: entry.preco_referencia_centimos === null ? item.precoUnitario : formatKzInput(entry.preco_referencia_centimos),
    });
  }

  const regrasFiscais = dados.regras.filter((regra) => regra.activo || regrasSeleccionadas.includes(regra.id));
  const baseOperacional = operacao.resumo?.valorTotal ?? null;
  const calculosFiscais = regrasFiscais
    .filter((regra) => regrasSeleccionadas.includes(regra.id))
    .map((regra) => {
      const base = regra.base_tipo === "valor_bruto" ? baseOperacional : regra.base_fixa_centimos;
      let valor: number | null = null;
      if (base !== null) {
        try {
          valor = calcularValorPercentual(base, regra.percentagem);
        } catch (reason) {
          if (!(reason instanceof RangeError)) throw reason;
        }
      }
      return { regra, base, valor };
    });
  let totalFiscalDisponivel: number | null = null;
  if (regrasSeleccionadas.length > 0 && baseOperacional !== null && calculosFiscais.every((item) => item.valor !== null)) {
    try {
      totalFiscalDisponivel = calcularDisponivelFinanceiro(baseOperacional, calculosFiscais.map((item) => ({
        valorCentimos: item.valor!,
        efeito: item.regra.efeito,
      })));
    } catch (reason) {
      if (!(reason instanceof RangeError)) throw reason;
    }
  }
  const responsavel = original ? dados.opcoes.responsaveis.find((item) => item.id === original.responsavel_id)?.nome : null;

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Link className="text-xs font-semibold text-[#7b293b] hover:underline" href="/backoffice/orcamentacao">← Voltar à Orçamentação</Link>
          <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.16em] text-[#a8792f]">{original ? original.codigo : "Novo registo"}</p>
          <h2 className="mt-2 text-2xl font-bold text-[#302829]">{original ? original.nome : "Criar orçamento"}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#766d69]">Registe os custos por categoria; o projecto é opcional e pode ser associado agora ou mais tarde.</p>
        </div>
        {original ? <div className="flex flex-wrap gap-2">
          <Link className={buttonSecondary} href={`/api/backoffice/orcamentacao/${original.id}/pdf`}>Descarregar PDF</Link>
          <Link className={buttonSecondary} href={`/api/backoffice/orcamentacao/${original.id}/excel`}>Descarregar Excel</Link>
          <button className={buttonSecondary} disabled={pendente} onClick={duplicar} type="button">Duplicar</button>
        </div> : null}
      </header>

      {mensagem ? <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{mensagem}</p> : null}
      {erro ? <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{erro}</p> : null}
      {toastMessage ? <div className="fixed right-4 top-4 z-50 flex max-w-md gap-3 rounded-2xl bg-red-50 px-5 py-4 text-sm text-red-800 shadow-lg" role="alert"><p>{toastMessage}</p><button aria-label="Fechar aviso" onClick={dismissToast} type="button">×</button></div> : null}

      <div className="rounded-2xl border border-[#ece5e1] bg-white p-5 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#a8792f]">Etapa {etapa + 1} de {etapasOrcamento.length} · {etapasOrcamento[etapa]}</p>
        <div aria-label="Progresso do orçamento" aria-valuemax={etapasOrcamento.length} aria-valuemin={1} aria-valuenow={etapa + 1} className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#f1ece9]" role="progressbar"><div className="h-full rounded-full bg-[#510f1d]" style={{ width: `${((etapa + 1) / etapasOrcamento.length) * 100}%` }} /></div>
        <p className="mt-3 text-xs text-[#817671]" role="status">{snapshot !== guardado.current && estadoRascunho === "Rascunho guardado." ? "Alterações por guardar…" : estadoRascunho}</p>
      </div>
      <form className="space-y-6" noValidate onSubmit={guardar}>
        <fieldset className="space-y-6" disabled={pendente}>
          {etapa === 0 ? <section className="rounded-2xl border border-[#ece5e1] bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5"><h3 className="text-lg font-bold text-[#37292c]">Dados do orçamento</h3><p className="mt-1 text-xs text-[#817671]">O cliente é obrigatório. A ligação a um projecto é opcional.</p></div>
            <div className="grid gap-4 md:grid-cols-2">
              <label className={label}>Nome do orçamento *<input aria-invalid={validacaoTentada && !nome.trim()} className={`${field} ${validacaoTentada && !nome.trim() ? "!border-red-500 ring-1 ring-red-500" : ""}`} maxLength={160} onChange={(event) => setNome(event.target.value)} required value={nome} /></label>
              <label className={label}>Cliente *<select aria-invalid={validacaoTentada && !clienteId} className={`${field} ${validacaoTentada && !clienteId ? "!border-red-500 ring-1 ring-red-500" : ""}`} onChange={(event) => setClienteId(event.target.value)} required value={clienteId}><option value="">Seleccione um cliente</option>{dados.opcoes.clientes.map((cliente) => <option key={cliente.id} value={cliente.id}>{cliente.nome}</option>)}</select></label>
              <label className={label}>Projecto associado (opcional)<select className={field} onChange={(event) => setProjectoId(event.target.value)} value={projectoId}><option value="">Sem projecto associado</option>{dados.opcoes.projectos.map((projecto) => <option key={projecto.id} value={projecto.id}>{projecto.codigo} · {projecto.nome}</option>)}</select></label>
              <label className={label}>Data prevista do evento<input className={field} onChange={(event) => setEvento(event.target.value)} type="date" value={evento} /></label>
              <label className={`${label} md:col-span-2`}>Descrição do serviço ou actividade<textarea className={`${field} min-h-20 py-2`} maxLength={5000} onChange={(event) => setDescricao(event.target.value)} value={descricao} /></label>
              {original ? <div className="text-xs text-[#766d69]">Responsável: <strong>{responsavel || "Utilizador do Backoffice"}</strong> · Estado: <strong>{original.estado === "finalizado" ? "Finalizado" : "Em elaboração"}</strong></div> : null}
            </div>
          </section> : null}

          {etapa === 1 ? <section className="rounded-2xl border border-[#ece5e1] bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><h3 className="text-lg font-bold text-[#37292c]">Custos operacionais</h3><p className="mt-1 text-xs leading-5 text-[#817671]">Adicione linhas em cada categoria. O preço sugerido do catálogo pode ser alterado neste orçamento sem mudar o catálogo.</p></div><Link className="text-xs font-semibold text-[#7b293b] hover:underline" href="/backoffice/orcamentacao/configuracoes">Gerir catálogo</Link></div>
            <div className="mt-5 space-y-5">
              {categoriasOrcamento.map((categoria) => {
                const subtotal = operacao.resumo?.[categoria] ?? 0;
                const categoriaItems = itens.filter((item) => item.categoria === categoria);
                return <div className="overflow-hidden rounded-xl border border-[#eee8e5]" key={categoria}>
                  <div className="flex items-center justify-between gap-2 bg-[#faf8f7] px-4 py-3"><div><h4 className="text-sm font-bold text-[#513640]">{nomesCategoriasOrcamento[categoria]}</h4><p className="mt-0.5 text-[11px] text-[#897e79]">Subtotal: {dinheiro(subtotal)}</p></div><button className={buttonSecondary} onClick={() => setItens((current) => [...current, { ...novaLinha(categoria, current.length), key: crypto.randomUUID() }])} type="button">Adicionar linha</button></div>
                  {categoriaItems.length ? <div className="divide-y divide-[#f1ece9]">
                    {categoriaItems.map((item) => {
                      const lineTotal = (() => {
                        const price = valorCentimos(item.precoUnitario);
                        const quantity = parseQuantidadeEscalada(item.quantidade);
                        if (price === null || quantity === null) return null;
                        try {
                          return calcularOrcamento([{ categoria, precoUnitarioCentimos: price, quantidade: item.quantidade }], "0")[categoria];
                        } catch (reason) {
                          if (reason instanceof RangeError) return null;
                          throw reason;
                        }
                      })();
                      return <div className="grid gap-3 p-4 lg:grid-cols-[1.3fr_1.5fr_1fr_0.7fr_1fr_auto] lg:items-end" key={item.key}>
                        <label className={label}>Item do catálogo<select className={field} onChange={(event) => escolherCatalogo(item, event.target.value)} value={item.catalogoId}><option value="">Escrever item</option>{dados.catalogo.filter((entry) => entry.categoria === categoria && (entry.activo || entry.id === item.catalogoId)).map((entry) => <option key={entry.id} value={entry.id}>{entry.nome}{entry.activo ? "" : " (inactivo)"}</option>)}</select></label>
                        <label className={label}>Descrição *<input aria-invalid={validacaoTentada && !item.descricao.trim()} className={`${field} ${validacaoTentada && !item.descricao.trim() ? "!border-red-500 ring-1 ring-red-500" : ""}`} maxLength={500} onChange={(event) => alterarItem(item.key, { descricao: event.target.value })} required value={item.descricao} /></label>
                        <label className={label}>Preço unitário (Kz) *<input aria-invalid={validacaoTentada && valorCentimos(item.precoUnitario) === null} className={`${field} ${validacaoTentada && valorCentimos(item.precoUnitario) === null ? "!border-red-500 ring-1 ring-red-500" : ""}`} inputMode="decimal" onChange={(event) => alterarItem(item.key, { precoUnitario: event.target.value })} placeholder="0,00" required value={item.precoUnitario} /></label>
                        <label className={label}>{categoria === "facilitadores" ? "Qtd./horas" : "Quantidade"} *<input aria-invalid={validacaoTentada && parseQuantidadeEscalada(item.quantidade) === null} className={`${field} ${validacaoTentada && parseQuantidadeEscalada(item.quantidade) === null ? "!border-red-500 ring-1 ring-red-500" : ""}`} inputMode="decimal" onChange={(event) => alterarItem(item.key, { quantidade: event.target.value })} placeholder="1" required value={item.quantidade} /></label>
                        <div className="text-xs text-[#766d69]"><span className="block font-semibold">Subtotal</span><span className="mt-1 block font-bold text-[#382e2f]">{lineTotal === null ? "—" : dinheiro(lineTotal)}</span></div>
                        <button aria-label={`Remover ${item.descricao || "linha"}`} className="min-h-10 rounded-xl px-3 text-xs font-semibold text-red-700 hover:bg-red-50" onClick={() => setItens((current) => current.filter((entry) => entry.key !== item.key))} type="button">Remover</button>
                      </div>;
                    })}
                  </div> : <p className="px-4 py-4 text-xs text-[#897e79]">Sem linhas nesta categoria.</p>}
                </div>;
              })}
            </div>
            {operacao.erro ? <p className="mt-4 text-xs text-red-700" role="alert">{operacao.erro}</p> : null}
            <div className="mt-5 grid gap-3 rounded-xl bg-[#faf7f5] p-4 sm:grid-cols-2 lg:grid-cols-4">
              <Resumo rotulo="Facilitadores" valor={dinheiro(operacao.resumo?.facilitadores ?? 0)} nota={`${percentagemCategoria(operacao.resumo?.facilitadores ?? 0, operacao.resumo?.subtotalBase ?? 0)}% do subtotal base`} />
              <Resumo rotulo="Merchandising" valor={dinheiro(operacao.resumo?.merchandising ?? 0)} nota={`${percentagemCategoria(operacao.resumo?.merchandising ?? 0, operacao.resumo?.subtotalBase ?? 0)}% do subtotal base`} />
              <Resumo rotulo="Custos Logísticos" valor={dinheiro(operacao.resumo?.logistica ?? 0)} nota={`${percentagemCategoria(operacao.resumo?.logistica ?? 0, operacao.resumo?.subtotalBase ?? 0)}% do subtotal base`} />
              <Resumo rotulo="Subtotal base" valor={dinheiro(operacao.resumo?.subtotalBase ?? 0)} />
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_2fr] sm:items-end">
              <label className={label}>Despesas Extras (%) *<input aria-invalid={validacaoTentada && parsePercentagemEscalada(percentagem) === null} className={`${field} ${validacaoTentada && parsePercentagemEscalada(percentagem) === null ? "!border-red-500 ring-1 ring-red-500" : ""}`} inputMode="decimal" min="0" onChange={(event) => setPercentagem(event.target.value)} required step="0.0001" type="number" value={percentagem} /></label>
              <p className="rounded-xl border border-[#eee8e5] px-4 py-3 text-xs leading-5 text-[#766d69]">Esta percentagem incide apenas uma vez sobre o subtotal base. Custos fixos como “Fundo de Maneio” podem ser adicionados como uma linha de Custos Logísticos.</p>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#510f1d] px-4 py-4 text-white"><span className="text-sm font-semibold">Despesas Extras: {dinheiro(operacao.resumo?.despesasExtras ?? 0)}</span><strong className="text-lg">Valor Total: {dinheiro(operacao.resumo?.valorTotal ?? 0)}</strong></div>
          </section> : null}

          {etapa === 2 ? <section className="rounded-2xl border border-[#ece5e1] bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div>
                <h3 className="text-lg font-bold text-[#37292c]">Regras fiscais</h3>
                <p className="mt-1 max-w-3xl text-xs leading-5 text-[#817671]">Active apenas as regras configuradas que se aplicam a este orçamento. A taxa e a base vêm das configurações; não precisa de voltar a introduzir valores aqui.</p>
              </div>
              <Link className="text-xs font-semibold text-[#7b293b] hover:underline" href="/backoffice/orcamentacao/configuracoes">Gerir configurações fiscais</Link>
            </div>
            <div className="mt-5 space-y-3">
              {regrasFiscais.length ? regrasFiscais.map((regra) => {
                const calculo = calculosFiscais.find((item) => item.regra.id === regra.id);
                const seleccionada = regrasSeleccionadas.includes(regra.id);
                return <label className={`flex cursor-pointer flex-col gap-2 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${seleccionada ? "border-[#b98a53] bg-[#fcfaf7]" : "border-[#eee8e5]"} ${!regra.activo ? "opacity-75" : ""}`} key={regra.id}>
                  <span className="flex items-start gap-3">
                    <input
                      checked={seleccionada}
                      className="mt-1 accent-[#510f1d]"
                      disabled={!regra.activo && !seleccionada}
                      onChange={(event) => setRegrasSeleccionadas((current) => event.target.checked
                        ? [...current, regra.id]
                        : current.filter((id) => id !== regra.id))}
                      type="checkbox"
                    />
                    <span>
                      <strong className="block text-sm text-[#3d3332]">{regra.nome}{!regra.activo ? " (histórica)" : ""}</strong>
                      <span className="mt-1 block text-xs text-[#827873]">
                        {regra.natureza === "iva" ? "IVA" : regra.natureza === "retencao" ? "Retenção" : "Outro encargo"} · {regra.percentagem}% · {regra.base_tipo === "valor_bruto" ? "sobre o total operacional" : `sobre a base fixa de ${dinheiro(regra.base_fixa_centimos ?? 0)}`} · {regra.efeito === "deducao" ? "deduzir" : "acrescentar"}
                      </span>
                    </span>
                  </span>
                  {seleccionada ? <span className="text-xs text-[#766d69] sm:text-right">
                    Base: {calculo?.base === null || calculo?.base === undefined ? "—" : dinheiro(calculo.base)}
                    <strong className="mt-1 block text-[#4d684d]">Valor calculado: {calculo?.valor === null || calculo?.valor === undefined ? "—" : dinheiro(calculo.valor)}</strong>
                  </span> : null}
                </label>;
              }) : <div className="rounded-xl bg-[#faf8f7] p-4 text-xs leading-5 text-[#817671]">
                Ainda não há regras fiscais disponíveis. <Link className="font-semibold text-[#7b293b] hover:underline" href="/backoffice/orcamentacao/configuracoes">Configure IVA ou outros encargos</Link> para os poder activar aqui.
              </div>}
            </div>
            <div className="mt-5 grid gap-3 rounded-xl border border-[#e7e0dc] p-4 sm:grid-cols-3">
              <Resumo rotulo="Base operacional" valor={regrasSeleccionadas.length && baseOperacional !== null ? dinheiro(baseOperacional) : "—"} />
              <Resumo rotulo="Regras fiscais activadas" valor={String(regrasSeleccionadas.length)} />
              <Resumo rotulo="Valor disponível após encargos" valor={totalFiscalDisponivel === null ? "—" : dinheiro(totalFiscalDisponivel)} />
            </div>
            <p className="mt-3 text-[11px] leading-5 text-[#827873]">O valor fiscal é apenas uma simulação informativa: nunca altera nem é somado ao Valor Total operacional. As configurações usadas ficam guardadas neste orçamento.</p>
          </section> : null}

          {etapa === 3 ? <section className="rounded-2xl border border-[#ece5e1] bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-lg font-bold text-[#37292c]">Observações</h3>
            <textarea className={`${field} mt-3 min-h-24 py-2`} maxLength={10000} onChange={(event) => setObservacoes(event.target.value)} value={observacoes} />
            <div className="mt-5 grid gap-3 rounded-xl bg-[#faf7f5] p-4 sm:grid-cols-3">
              <Resumo rotulo="Orçamento" valor={nome || "Sem nome"} />
              <Resumo rotulo="Cliente" valor={dados.opcoes.clientes.find((cliente) => cliente.id === clienteId)?.nome ?? "Não seleccionado"} />
              <Resumo rotulo="Total operacional" valor={operacao.resumo ? dinheiro(operacao.resumo.valorTotal) : "—"} />
            </div>
          </section> : null}
        </fieldset>

        <footer className="flex flex-col justify-between gap-3 rounded-2xl border border-[#ece5e1] bg-white p-4 shadow-sm sm:flex-row sm:items-center">
          <p className="text-xs leading-5 text-[#817671]">{original?.estado === "finalizado" ? "Finalizado significa concluído internamente, não aprovado pelo cliente." : "Pode guardar em elaboração e continuar a editar mais tarde."}</p>
          <div className="flex flex-wrap gap-2">
            {original ? <><button className={buttonSecondary} disabled={pendente} onClick={alterarEstado} type="button">{original.estado === "finalizado" ? "Reabrir elaboração" : "Finalizar orçamento"}</button><button className="min-h-10 rounded-xl border border-red-200 px-4 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50" disabled={pendente} onClick={eliminar} type="button">Eliminar</button></> : null}
            <button className={buttonSecondary} disabled={pendente} onClick={guardarESair} type="button">Guardar e sair</button>
            {etapa > 0 ? <button className={buttonSecondary} disabled={pendente} onClick={() => { setValidacaoTentada(false); dismissToast(); setEtapa((value) => value - 1); }} type="button">Voltar</button> : null}
            {etapa < etapasOrcamento.length - 1 ? <button className={button} disabled={pendente} onClick={seguinte} type="button">Continuar</button> : <button className={button} disabled={pendente} type="submit">{pendente ? "A guardar…" : "Guardar orçamento"}</button>}
          </div>
        </footer>
      </form>
    </div>
  );
}

function percentagemCategoria(valor: number, subtotal: number) {
  return subtotal ? ((valor / subtotal) * 100).toFixed(2).replace(".", ",") : "0,00";
}

function Resumo({ rotulo, valor, nota }: { rotulo: string; valor: string; nota?: string }) {
  return <div><p className="text-[11px] font-medium text-[#837873]">{rotulo}</p><p className="mt-1 text-sm font-bold text-[#3d2c2f]">{valor}</p>{nota ? <p className="mt-1 text-[10px] text-[#837873]">{nota}</p> : null}</div>;
}
