"use client";

import Link from "next/link";
import { useState, useTransition, type FormEvent } from "react";
import { formatKzInput } from "../../lib/money";
import { categoriasOrcamento, nomesCategoriasOrcamento } from "../../lib/orcamentacao/calculos";
import { desactivarRegraFiscal, guardarItemCatalogo, guardarRegraFiscal } from "./actions";

type Dados = Awaited<ReturnType<typeof import("./actions").dadosConfiguracoesOrcamentacao>>;
type Catalogo = Dados["catalogo"][number];
type Regra = Dados["regras"][number];

type CatalogoForm = { id?: string; nome: string; descricao: string; categoria: typeof categoriasOrcamento[number]; precoReferencia: string; activo: boolean };
type RegraForm = { id?: string; nome: string; natureza: "iva" | "retencao" | "outro"; percentagem: string; baseTipo: "valor_bruto" | "valor_manual"; baseFixa: string; efeito: "deducao" | "acrescimo" };

const card = "rounded-2xl border border-[#ece5e1] bg-white p-5 shadow-sm";
const field = "mt-1 min-h-10 w-full rounded-xl border border-[#e6dedb] bg-white px-3 text-sm outline-none focus:border-[#8c3447]";
const button = "inline-flex min-h-10 items-center justify-center rounded-xl bg-[#510f1d] px-4 text-xs font-semibold text-white hover:bg-[#6e1d30] disabled:opacity-50";
const buttonSecondary = "inline-flex min-h-9 items-center justify-center rounded-xl border border-[#e9e1dd] bg-white px-3 text-xs font-semibold text-[#5b1b2a] hover:bg-[#fbf8f6]";

const novoCatalogo = (): CatalogoForm => ({ nome: "", descricao: "", categoria: "facilitadores", precoReferencia: "", activo: true });
const novaRegra = (): RegraForm => ({ nome: "", natureza: "iva", percentagem: "", baseTipo: "valor_bruto", baseFixa: "", efeito: "deducao" });

export default function OrcamentacaoConfiguracoes({ dados }: { dados: Dados }) {
  const [catalogoForm, setCatalogoForm] = useState<CatalogoForm>(novoCatalogo);
  const [regraForm, setRegraForm] = useState<RegraForm>(novaRegra);
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");
  const [pendente, startTransition] = useTransition();

  function guardarCatalogo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(""); setMensagem("");
    startTransition(async () => {
      try {
        await guardarItemCatalogo(catalogoForm);
        setCatalogoForm(novoCatalogo());
        setMensagem("Item do catálogo guardado.");
        window.location.reload();
      } catch (reason) {
        setErro(reason instanceof Error ? reason.message : "Não foi possível guardar o item.");
      }
    });
  }

  function guardarRegra(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(""); setMensagem("");
    startTransition(async () => {
      try {
        await guardarRegraFiscal(regraForm);
        setRegraForm(novaRegra());
        setMensagem("Nova configuração fiscal guardada. Os orçamentos existentes mantêm os valores anteriores.");
        window.location.reload();
      } catch (reason) {
        setErro(reason instanceof Error ? reason.message : "Não foi possível guardar a configuração fiscal.");
      }
    });
  }

  function editarCatalogo(item: Catalogo) {
    setCatalogoForm({
      id: item.id,
      nome: item.nome,
      descricao: item.descricao,
      categoria: item.categoria,
      precoReferencia: item.preco_referencia_centimos === null ? "" : formatKzInput(item.preco_referencia_centimos),
      activo: item.activo,
    });
    document.getElementById("form-catalogo")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function editarRegra(regra: Regra) {
    setRegraForm({
      id: regra.id,
      nome: regra.nome,
      natureza: regra.natureza,
      percentagem: String(regra.percentagem),
      baseTipo: regra.base_tipo,
      baseFixa: regra.base_fixa_centimos == null ? "" : formatKzInput(regra.base_fixa_centimos),
      efeito: regra.efeito,
    });
    document.getElementById("form-fiscal")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function inactivar(regra: Regra) {
    if (!window.confirm(`Desactivar a regra fiscal “${regra.nome}”? Os orçamentos já guardados manterão os seus valores.`)) return;
    setErro(""); setMensagem("");
    startTransition(async () => {
      try {
        await desactivarRegraFiscal(regra.id);
        setMensagem("Regra fiscal desactivada.");
        window.location.reload();
      } catch (reason) {
        setErro(reason instanceof Error ? reason.message : "Não foi possível desactivar a regra.");
      }
    });
  }

  return (
    <div className="space-y-7">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#a8792f]">Preferências do módulo</p><h2 className="mt-2 text-2xl font-bold text-[#302829]">Catálogo e regras fiscais</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-[#766d69]">Gerir itens reutilizáveis e as taxas que serão usadas nos cálculos fiscais dos próximos orçamentos.</p></div>
        <Link className={buttonSecondary} href="/backoffice/orcamentacao">Voltar aos orçamentos</Link>
      </header>

      {mensagem ? <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{mensagem}</p> : null}
      {erro ? <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{erro}</p> : null}

      <section className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-5">
          <div className={card}>
            <h3 className="text-lg font-bold text-[#37292c]">Catálogo de despesas</h3>
            <p className="mt-1 text-xs leading-5 text-[#817671]">Os preços do catálogo são sugestões editáveis. Cada orçamento guarda uma cópia dos dados que usou; alterar o catálogo não altera orçamentos anteriores.</p>
            <form className="mt-5 space-y-3" id="form-catalogo" onSubmit={guardarCatalogo}>
              <label className="block text-xs font-semibold text-[#514a47]">Nome do item<input className={field} maxLength={180} onChange={(event) => setCatalogoForm({ ...catalogoForm, nome: event.target.value })} required value={catalogoForm.nome} /></label>
              <label className="block text-xs font-semibold text-[#514a47]">Descrição<input className={field} maxLength={1000} onChange={(event) => setCatalogoForm({ ...catalogoForm, descricao: event.target.value })} value={catalogoForm.descricao} /></label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#514a47]">Categoria<select className={field} onChange={(event) => setCatalogoForm({ ...catalogoForm, categoria: event.target.value as CatalogoForm["categoria"] })} value={catalogoForm.categoria}>{categoriasOrcamento.map((item) => <option key={item} value={item}>{nomesCategoriasOrcamento[item]}</option>)}</select></label>
                <label className="block text-xs font-semibold text-[#514a47]">Preço de referência (Kz)<input className={field} inputMode="decimal" onChange={(event) => setCatalogoForm({ ...catalogoForm, precoReferencia: event.target.value })} placeholder="Opcional" value={catalogoForm.precoReferencia} /></label>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#514a47]"><input checked={catalogoForm.activo} onChange={(event) => setCatalogoForm({ ...catalogoForm, activo: event.target.checked })} type="checkbox" />Disponível para novos orçamentos</label>
              <div className="flex gap-2"><button className={button} disabled={pendente} type="submit">{catalogoForm.id ? "Actualizar item" : "Adicionar ao catálogo"}</button>{catalogoForm.id ? <button className={buttonSecondary} onClick={() => setCatalogoForm(novoCatalogo())} type="button">Cancelar edição</button> : null}</div>
            </form>
          </div>
          <div className="space-y-2">
            {dados.catalogo.length ? dados.catalogo.map((item) => <article className={`${card} flex flex-wrap items-center justify-between gap-3`} key={item.id}>
              <div><p className="font-semibold text-[#3d3332]">{item.nome} {!item.activo ? <span className="text-[10px] font-semibold text-[#9b6b16]">(inactivo)</span> : null}</p><p className="mt-1 text-xs text-[#827873]">{nomesCategoriasOrcamento[item.categoria]} · {item.preco_referencia_centimos === null ? "Sem preço sugerido" : `${formatKzInput(item.preco_referencia_centimos)} Kz`}</p></div>
              <button className={buttonSecondary} onClick={() => editarCatalogo(item)} type="button">Editar</button>
            </article>) : <p className={`${card} text-sm text-[#817671]`}>O catálogo ainda está vazio. Os exemplos do CSV não foram importados; adicione apenas os itens que pretende reutilizar.</p>}
          </div>
        </div>

        <div className="space-y-5">
          <div className={card}>
            <h3 className="text-lg font-bold text-[#37292c]">Configurações fiscais</h3>
            <p className="mt-1 text-xs leading-5 text-[#817671]">Defina aqui IVA, retenções e outros encargos. A taxa e a base configuradas são usadas nos cálculos automáticos; cada componente pode ter um tratamento diferente.</p>
            <form className="mt-5 space-y-3" id="form-fiscal" onSubmit={guardarRegra}>
              <label className="block text-xs font-semibold text-[#514a47]">Nome da regra<input className={field} maxLength={120} onChange={(event) => setRegraForm({ ...regraForm, nome: event.target.value })} placeholder="Ex.: IVA serviço" required value={regraForm.nome} /></label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-[#514a47]">Tipo<select className={field} onChange={(event) => setRegraForm({ ...regraForm, natureza: event.target.value as RegraForm["natureza"] })} value={regraForm.natureza}><option value="iva">IVA</option><option value="retencao">Retenção</option><option value="outro">Outro encargo fiscal</option></select></label>
                <label className="block text-xs font-semibold text-[#514a47]">Percentagem<input className={field} inputMode="decimal" min="0" onChange={(event) => setRegraForm({ ...regraForm, percentagem: event.target.value })} placeholder="Introduza a taxa aplicável" required step="0.0001" type="number" value={regraForm.percentagem} /></label>
                <label className="block text-xs font-semibold text-[#514a47]">Base de cálculo<select className={field} onChange={(event) => setRegraForm({ ...regraForm, baseTipo: event.target.value as RegraForm["baseTipo"] })} value={regraForm.baseTipo}><option value="valor_bruto">Valor total operacional do orçamento</option><option value="valor_manual">Base fixa configurada aqui</option></select></label>
                {regraForm.baseTipo === "valor_manual" ? <label className="block text-xs font-semibold text-[#514a47]">Valor da base fixa (Kz)<input className={field} inputMode="decimal" onChange={(event) => setRegraForm({ ...regraForm, baseFixa: event.target.value })} placeholder="Introduza o valor a reutilizar" required value={regraForm.baseFixa} /></label> : null}
                <label className="block text-xs font-semibold text-[#514a47]">Efeito no valor disponível<select className={field} onChange={(event) => setRegraForm({ ...regraForm, efeito: event.target.value as RegraForm["efeito"] })} value={regraForm.efeito}><option value="deducao">Deduzir do valor bruto</option><option value="acrescimo">Adicionar ao valor bruto</option></select></label>
              </div>
              <p className="rounded-xl bg-[#faf7f5] p-3 text-xs leading-5 text-[#716762]">No orçamento, basta activar as regras que pretende usar. A taxa, a base e o efeito configurados são aplicados automaticamente; cada orçamento guarda uma cópia dos valores usados.</p>
              <div className="flex gap-2"><button className={button} disabled={pendente} type="submit">{regraForm.id ? "Guardar nova versão" : "Adicionar configuração fiscal"}</button>{regraForm.id ? <button className={buttonSecondary} onClick={() => setRegraForm(novaRegra())} type="button">Cancelar</button> : null}</div>
            </form>
          </div>
          <div className="space-y-2">
            {dados.regras.length ? dados.regras.map((regra) => <article className={`${card} flex flex-wrap items-center justify-between gap-3`} key={regra.id}>
              <div><p className="font-semibold text-[#3d3332]">{regra.nome} {!regra.activo ? <span className="text-[10px] font-semibold text-[#9b6b16]">(inactiva)</span> : null}</p><p className="mt-1 text-xs text-[#827873]">{regra.natureza === "iva" ? "IVA" : regra.natureza === "retencao" ? "Retenção" : "Outro"} · {regra.percentagem}% · {regra.base_tipo === "valor_bruto" ? "total operacional" : `base fixa ${formatKzInput(regra.base_fixa_centimos ?? 0)} Kz`} · {regra.efeito === "deducao" ? "dedução" : "acréscimo"}</p></div>
              <div className="flex gap-2">{regra.activo ? <><button className={buttonSecondary} onClick={() => editarRegra(regra)} type="button">Editar</button><button className="text-xs font-semibold text-red-700 hover:underline" disabled={pendente} onClick={() => inactivar(regra)} type="button">Desactivar</button></> : null}</div>
            </article>) : <p className={`${card} text-sm text-[#817671]`}>Ainda não existem regras fiscais. Adicione apenas taxas confirmadas pela área financeira.</p>}
          </div>
        </div>
      </section>
    </div>
  );
}
