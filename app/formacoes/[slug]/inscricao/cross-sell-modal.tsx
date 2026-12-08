"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { CrossSellOffer } from "../../../lib/cross-sell";
import { crossSellTotal } from "../../../lib/cross-sell-total";
import { validateVoucherQuote, type VoucherItem, type VoucherQuote } from "../../../voucher-code-field";

export default function CrossSellModal({
  suggestions,
  baseItems,
  baseAmount,
  email,
  studentToken,
  voucher,
  priceOf,
  amountLabel,
  sourceTitle,
  onClose,
  onContinue,
}: {
  suggestions: CrossSellOffer[];
  baseItems: VoucherItem[];
  baseAmount: number;
  email: string;
  studentToken?: string;
  voucher: VoucherQuote | null;
  priceOf: (amount: number) => number;
  amountLabel: (amount: number) => string;
  sourceTitle: string;
  onClose: () => void;
  onContinue: (offers: CrossSellOffer[], quote: VoucherQuote | null) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<CrossSellOffer[]>([]);
  const [offerIndex, setOfferIndex] = useState(0);
  const [quote, setQuote] = useState(voucher);
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function toggle(offer: CrossSellOffer) {
    const next = selected.some((item) => item.slug === offer.slug)
      ? selected.filter((item) => item.slug !== offer.slug)
      : [...selected, offer];
    setError("");
    if (!voucher) {
      setSelected(next);
      return;
    }
    if (next.length === 0) {
      setSelected(next);
      setQuote(voucher);
      return;
    }
    setValidating(true);
    try {
      const nextQuote = await validateVoucherQuote({
        code: voucher.code,
        email,
        studentToken,
        items: [...baseItems, ...next.map((item) => ({ courseSlug: item.slug, variantId: item.variantId }))],
      });
      setSelected(next);
      setQuote(nextQuote);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível validar o voucher.");
    } finally {
      setValidating(false);
    }
  }

  const total = crossSellTotal(baseAmount, selected, priceOf, quote);
  const offer = suggestions[offerIndex];
  if (!offer) return null;
  const isSelected = selected.some((item) => item.slug === offer.slug);
  const previousSelections = selected.filter((item) => item.slug !== offer.slug);
  const isJanuaryGuide = baseItems[0]?.courseSlug === "o-negocio-e-meu" &&
    offer.slug === "janeiro-comeca-em-novembro";

  return (
    <dialog
      aria-labelledby="cross-sell-title"
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-[560px] overflow-y-auto rounded-[24px] bg-white p-5 text-[#211d1e] shadow-2xl backdrop:bg-[#211d1e]/60 sm:p-8"
      onCancel={(event) => {
        event.preventDefault();
        if (!validating) onClose();
      }}
      ref={dialog}
    >
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-2xl font-bold leading-tight text-[#510f1d] sm:text-3xl" id="cross-sell-title">
          {isJanuaryGuide ? "Prepare também as suas finanças para o novo ano" : "Dê mais valor à sua preparação"}
        </h2>
        <button aria-label="Fechar e voltar à revisão" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#f5f2f1] text-xl disabled:opacity-50" disabled={validating} onClick={onClose} type="button">×</button>
      </div>
      <p className="mt-2 text-sm leading-6 text-[#716a69]">Uma sugestão para complementar a sua compra de {sourceTitle}</p>
      <article className="mt-5 rounded-2xl border border-[#eee8e5] bg-[#fffdf9] p-4 sm:p-5">
        <div className="flex items-start gap-4">
          <Image alt={`Capa de ${offer.title}`} className="h-28 w-20 flex-none rounded-lg object-cover sm:h-36 sm:w-28" height={144} src={offer.image} width={112} />
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#211d1e]">{offer.title}</h3>
            {offer.variantId !== "default" ? <p className="mt-1 text-sm text-[#716a69]">Opção: {offer.variantLabel}</p> : null}
            <p className="mt-2 text-lg font-bold text-[#510f1d]">{amountLabel(priceOf(offer.amountKz))}</p>
            {voucher ? <p className="text-xs text-[#716a69]">Preço antes do desconto do voucher.</p> : null}
            <p className="mt-2 text-sm leading-6 text-[#514a49]">{offer.reason}</p>
          </div>
        </div>
      </article>
      {previousSelections.length > 0 ? (
        <ul className="mt-4 space-y-2" aria-label="Produtos adicionais seleccionados">
          {previousSelections.map((item) => (
            <li className="flex items-center justify-between gap-3 text-sm" key={item.slug}>
              <span>Adicionado: {item.title}</span>
              <button className="min-h-11 text-[#510f1d] underline disabled:opacity-50" disabled={validating} onClick={() => void toggle(item)} type="button">Retirar</button>
            </li>
          ))}
        </ul>
      ) : null}
      {validating ? <p className="mt-4 text-sm" role="status">A validar o voucher para a nova compra…</p> : null}
      {error ? <p className="mt-4 text-sm text-[#a43832]" role="alert">{error} A sua selecção anterior mantém-se.</p> : null}
      <p className="mt-5 text-lg font-bold">Total: {amountLabel(total)}</p>
      {quote ? <p className="mt-1 text-sm text-[#3e6b4e]">Desconto voucher: −{amountLabel(quote.discountAmountKz)}</p> : null}
      <div className="mt-5 flex flex-col gap-2">
        {isSelected ? (
          <>
            <p className="text-sm font-semibold text-[#3e6b4e]" role="status">Adicionado à sua compra.</p>
            <button className="min-h-12 rounded-full bg-[#510f1d] px-5 text-sm font-bold text-white disabled:opacity-50" disabled={validating} onClick={() => onContinue(selected, quote)} type="button">Continuar para pagamento</button>
            {offerIndex + 1 < suggestions.length ? <button className="min-h-11 text-sm font-semibold text-[#510f1d] underline disabled:opacity-50" disabled={validating} onClick={() => { setError(""); setOfferIndex(offerIndex + 1); }} type="button">Ver outra sugestão</button> : null}
            <button className="min-h-11 text-sm text-[#716a69] underline disabled:opacity-50" disabled={validating} onClick={() => void toggle(offer)} type="button">Retirar {offer.title}</button>
          </>
        ) : (
          <>
            <button className="min-h-12 rounded-full bg-[#510f1d] px-5 text-sm font-bold text-white disabled:opacity-50" disabled={validating} onClick={() => void toggle(offer)} type="button">Adicionar por {amountLabel(priceOf(offer.amountKz))}</button>
            <button className="min-h-11 text-sm text-[#716a69] underline disabled:opacity-50" disabled={validating} onClick={() => onContinue(selected, quote)} type="button">Não, obrigado. Continuar sem esta sugestão</button>
          </>
        )}
      </div>
    </dialog>
  );
}
