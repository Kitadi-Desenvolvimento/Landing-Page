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
  onClose: () => void;
  onContinue: (offers: CrossSellOffer[], quote: VoucherQuote | null) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<CrossSellOffer[]>([]);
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
    setSelected(next);
    setError("");
    if (!voucher) return;
    if (next.length === 0) {
      setQuote(voucher);
      return;
    }
    setValidating(true);
    setQuote(null);
    try {
      setQuote(await validateVoucherQuote({
        code: voucher.code,
        email,
        studentToken,
        items: [...baseItems, ...next.map((item) => ({ courseSlug: item.slug, variantId: item.variantId }))],
      }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível validar o voucher.");
    } finally {
      setValidating(false);
    }
  }

  const total = crossSellTotal(baseAmount, selected, priceOf, quote);

  return (
    <dialog
      aria-labelledby="cross-sell-title"
      className="m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-[640px] overflow-y-auto rounded-[24px] bg-white p-6 text-[#211d1e] shadow-2xl backdrop:bg-[#211d1e]/60 sm:p-8"
      onCancel={(event) => {
        event.preventDefault();
        if (!validating) onClose();
      }}
      ref={dialog}
    >
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-xl font-bold" id="cross-sell-title">Quer acrescentar à sua compra?</h2>
        <button aria-label="Fechar e voltar à revisão" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#f5f2f1] text-xl disabled:opacity-50" disabled={validating} onClick={onClose} type="button">×</button>
      </div>
      <p className="mt-2 text-sm text-[#716a69]">Escolha os produtos que deseja incluir no mesmo pagamento.</p>
      <div className="mt-5 space-y-3">
        {suggestions.map((offer) => {
          const isSelected = selected.some((item) => item.slug === offer.slug);
          return (
            <article className="flex flex-col gap-3 rounded-2xl border border-[#eee8e5] p-4 sm:flex-row sm:items-center" key={offer.slug}>
              <Image alt="" className="size-16 flex-none rounded-xl object-cover" height={64} src={offer.image} width={64} />
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold">{offer.title} · {amountLabel(priceOf(offer.amountKz))}</h3>
                <p className="mt-1 text-sm text-[#716a69]">{offer.reason}</p>
              </div>
              <button aria-pressed={isSelected} className="min-h-11 rounded-full border border-[#510f1d] px-4 text-sm font-semibold text-[#510f1d] disabled:opacity-50" disabled={validating} onClick={() => void toggle(offer)} type="button">
                {isSelected ? "Retirar" : "Adicionar"}
              </button>
            </article>
          );
        })}
      </div>
      {validating ? <p className="mt-4 text-sm" role="status">A validar o voucher para a nova compra…</p> : null}
      {error ? <p className="mt-4 text-sm text-[#a43832]" role="alert">{error} Retire os produtos adicionados ou escolha Pular.</p> : null}
      <p className="mt-5 text-lg font-bold">Total: {amountLabel(total)}</p>
      {quote ? <p className="mt-1 text-sm text-[#3e6b4e]">Desconto voucher: −{amountLabel(quote.discountAmountKz)}</p> : null}
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
        <button className="min-h-12 flex-1 rounded-full border border-[#e7e1df] px-5 text-sm font-semibold disabled:opacity-50" disabled={validating} onClick={() => onContinue([], voucher)} type="button">Pular</button>
        <button className="min-h-12 flex-1 rounded-full bg-[#510f1d] px-5 text-sm font-semibold text-white disabled:opacity-50" disabled={validating || Boolean(error)} onClick={() => onContinue(selected, quote)} type="button">Continuar para pagamento</button>
      </div>
    </dialog>
  );
}
