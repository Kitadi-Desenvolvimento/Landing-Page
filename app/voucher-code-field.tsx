"use client";

import { useEffect, useRef, useState } from "react";
import { formatStudentPrice } from "./lib/student-discount";
import { parseKzMinorUnits } from "./lib/money";

export type VoucherQuote = {
  code: string;
  kind: "gift" | "discount";
  originalAmountKz: number;
  discountAmountKz: number;
  amountKz: number;
};

export type VoucherItem = {
  courseSlug: string;
  variantId?: string;
};

function isVoucherQuote(value: unknown): value is VoucherQuote {
  if (typeof value !== "object" || value === null) return false;
  const result = value as Record<string, unknown>;
  return (
    typeof result.code === "string" &&
    (result.kind === "gift" || result.kind === "discount") &&
    typeof result.originalAmountKz === "number" &&
    typeof result.discountAmountKz === "number" &&
    typeof result.amountKz === "number" &&
    parseKzMinorUnits(result.originalAmountKz) !== null &&
    parseKzMinorUnits(result.discountAmountKz) !== null &&
    parseKzMinorUnits(result.amountKz) !== null &&
    result.discountAmountKz > 0 &&
    result.amountKz >= 0
  );
}

function voucherErrorMessage(error: unknown) {
  if (typeof error !== "string") return "Não foi possível validar o voucher.";
  if (error === "voucher_unavailable" || error === "voucher_invalid") {
    return "Código inválido, expirado ou já utilizado.";
  }
  if (error === "voucher_not_applicable") {
    return "Este código não se aplica aos produtos seleccionados.";
  }
  if (error === "voucher_student_discount_conflict") {
    return "O voucher não acumula com o desconto de aluno. Remova o desconto de aluno para o utilizar.";
  }
  return "Não foi possível validar o voucher. Tente novamente.";
}

export async function validateVoucherQuote({
  code,
  email,
  items,
  studentToken,
}: {
  code: string;
  email: string;
  items: VoucherItem[];
  studentToken?: string;
}): Promise<VoucherQuote> {
  const response = await fetch("/api/payments/vouchers/validate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, email, items, ...(studentToken ? { studentToken } : {}) }),
  });
  const result: unknown = await response.json();
  if (!response.ok) {
    const reason = typeof result === "object" && result !== null && "error" in result
      ? result.error
      : null;
    throw new Error(voucherErrorMessage(reason));
  }
  if (!isVoucherQuote(result)) throw new Error("O serviço de vouchers devolveu uma resposta inválida.");
  return result;
}

export default function VoucherCodeField({
  items,
  email,
  studentToken,
  value,
  onChange,
}: {
  items: VoucherItem[];
  email: string;
  studentToken?: string;
  value: VoucherQuote | null;
  onChange: (quote: VoucherQuote | null) => void;
}) {
  const [code, setCode] = useState(value?.code ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const onChangeRef = useRef(onChange);
  const applicabilityKey = JSON.stringify({ items, email, studentToken });
  const previousApplicabilityKey = useRef(applicabilityKey);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (previousApplicabilityKey.current === applicabilityKey) return;
    previousApplicabilityKey.current = applicabilityKey;
    onChangeRef.current(null);
  }, [applicabilityKey]);

  async function apply() {
    setBusy(true);
    setError("");
    try {
      const quote = await validateVoucherQuote({ code, email, items, studentToken });
      setCode(quote.code);
      onChange(quote);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível validar o voucher.");
      onChange(null);
    } finally {
      setBusy(false);
    }
  }

  function clear() {
    setCode("");
    setError("");
    onChange(null);
  }

  return (
    <section className="mb-5 rounded-2xl border border-[#e7e1df] bg-[#faf9f8] p-4">
      <label className="block text-sm font-semibold text-[#510f1d]" htmlFor="voucher-code">
        Tem um voucher?
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          autoComplete="off"
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-[#e7e1df] bg-white px-3 text-sm uppercase outline-none focus:border-[#ae7d32]"
          id="voucher-code"
          maxLength={40}
          onChange={(event) => {
            setCode(event.target.value.toUpperCase());
            setError("");
            onChange(null);
          }}
          placeholder="Introduza o código"
          value={code}
        />
        {value ? (
          <button
            className="min-h-11 rounded-full border border-[#510f1d] px-4 text-sm font-semibold text-[#510f1d]"
            onClick={clear}
            type="button"
          >
            Remover
          </button>
        ) : (
          <button
            className="min-h-11 rounded-full bg-[#510f1d] px-5 text-sm font-semibold text-white disabled:opacity-50"
            disabled={busy || !code.trim() || !email.trim()}
            onClick={() => void apply()}
            type="button"
          >
            {busy ? "A validar…" : "Aplicar"}
          </button>
        )}
      </div>
      {value ? (
        <p className="mt-2 text-sm font-medium text-[#3e6b4e]" role="status">
          Voucher aplicado: menos {formatStudentPrice(value.discountAmountKz)}.
        </p>
      ) : null}
      {!email.trim() && !value ? (
        <p className="mt-2 text-xs text-[#716a69]">Indique primeiro o email de compra para validar o código.</p>
      ) : null}
      {error ? <p className="mt-2 text-sm text-[#a43832]" role="alert">{error}</p> : null}
    </section>
  );
}
