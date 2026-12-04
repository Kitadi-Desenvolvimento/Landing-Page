"use client";

import { useState, type FormEvent } from "react";
import { messageFromApiBody } from "../lib/api-error-messages";
import type { ServiceRecord } from "../lib/service-types";
import MoneyInput from "./money-input";
import { isServiceRecord } from "./service-catalog-client";
import { formatKzInput, minorUnitsToKz, parseKzMinorUnits } from "../lib/money";

export default function ServiceEditor({
  service,
  onClose,
  onSaved,
}: {
  service: ServiceRecord | null;
  onClose: () => void;
  onSaved: (service: ServiceRecord) => void;
}) {
  const [name, setName] = useState(service?.name ?? "");
  const [description, setDescription] = useState(service?.description ?? "");
  const [referenceAmount, setReferenceAmount] = useState(() => {
    const minorUnits = parseKzMinorUnits(service?.reference_amount_kz ?? null);
    return minorUnits === null ? "" : formatKzInput(minorUnits);
  });
  const [active, setActive] = useState(service?.active ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountMinorUnits = referenceAmount.trim()
      ? parseKzMinorUnits(referenceAmount)
      : null;
    if (referenceAmount.trim() && (amountMinorUnits === null || amountMinorUnits <= 0)) {
      setError("Indique um preço de referência válido ou deixe o campo vazio.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const response = await fetch(
        service ? `/api/backoffice/services/${service.id}` : "/api/backoffice/services",
        {
          method: service ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            description,
            referenceAmountKz: amountMinorUnits === null
              ? null
              : minorUnitsToKz(amountMinorUnits),
            ...(service ? { active } : {}),
          }),
        },
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(messageFromApiBody(result, "Não foi possível guardar o serviço."));
      }
      if (!isServiceRecord(result)) {
        throw new Error("O servidor devolveu dados de serviço inválidos.");
      }
      onSaved(result);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Não foi possível guardar o serviço.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-[#211d1e]/50 p-4">
      <section
        aria-labelledby="service-editor-title"
        aria-modal="true"
        className="my-auto w-full max-w-[560px] rounded-[24px] bg-white p-5 shadow-2xl sm:p-7"
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#ae7d32]">Catálogo Kitadi</p>
            <h2 className="mt-2 text-[21px] font-bold text-[#342c2d]" id="service-editor-title">
              {service ? "Editar serviço" : "Criar serviço"}
            </h2>
          </div>
          <button
            aria-label="Fechar"
            className="flex size-9 items-center justify-center rounded-full bg-[#f6f2f0] text-[#625858]"
            disabled={saving}
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </div>
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <label className="block text-[11px] font-semibold text-[#514849]">
            Nome do serviço
            <input
              className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] px-3 text-[12px]"
              maxLength={160}
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
          </label>
          <label className="block text-[11px] font-semibold text-[#514849]">
            Descrição (opcional)
            <textarea
              className="mt-1.5 min-h-20 w-full rounded-xl border border-[#e7e1df] px-3 py-2 text-[12px]"
              maxLength={1000}
              onChange={(event) => setDescription(event.target.value)}
              value={description}
            />
          </label>
          <label className="block text-[11px] font-semibold text-[#514849]">
            Preço de referência (opcional)
            <MoneyInput
              className="mt-1.5 h-11 w-full rounded-xl border border-[#e7e1df] px-3 text-[12px]"
              min="0.01"
              onChange={(event) => setReferenceAmount(event.target.value)}
              value={referenceAmount}
            />
          </label>
          {service ? (
            <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-[#514849]">
              <input checked={active} onChange={(event) => setActive(event.target.checked)} type="checkbox" />
              Disponível para novos pagamentos
            </label>
          ) : null}
          {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-[11px] text-red-800" role="alert">{error}</p> : null}
          <div className="flex justify-end gap-2 border-t border-[#f0ecea] pt-4">
            <button
              className="rounded-full border border-[#e7e1df] px-4 py-2.5 text-[11px] font-semibold text-[#716a69]"
              disabled={saving}
              onClick={onClose}
              type="button"
            >
              Cancelar
            </button>
            <button
              className="rounded-full bg-[#510f1d] px-5 py-2.5 text-[11px] font-semibold text-white disabled:opacity-60"
              disabled={saving}
              type="submit"
            >
              {saving ? "A guardar…" : "Guardar serviço"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
