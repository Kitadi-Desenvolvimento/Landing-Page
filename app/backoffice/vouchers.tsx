"use client";

import { useEffect, useState, type FormEvent } from "react";
import { formatKz, type DashboardProduct } from "./dashboard-data";
import { messageFromApiBody } from "../lib/api-error-messages";
import MoneyInput from "./money-input";

type Voucher = {
  id: string;
  code: string;
  kind: "gift" | "discount";
  discount_type: "percent" | "fixed" | null;
  discount_value: number | null;
  product_slug: string | null;
  variant_id: string | null;
  recipient_email: string | null;
  max_uses: number;
  active: boolean;
  expires_at: string | null;
  created_at: string;
  usage: { reserved: number; redeemed: number };
};

function isVoucher(value: unknown): value is Voucher {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  const usage = row.usage;
  return (
    typeof row.id === "string" &&
    typeof row.code === "string" &&
    (row.kind === "gift" || row.kind === "discount") &&
    (row.discount_type === "percent" || row.discount_type === "fixed" || row.discount_type === null) &&
    (typeof row.discount_value === "number" || row.discount_value === null) &&
    (typeof row.product_slug === "string" || row.product_slug === null) &&
    (typeof row.variant_id === "string" || row.variant_id === null) &&
    (typeof row.recipient_email === "string" || row.recipient_email === null) &&
    typeof row.max_uses === "number" &&
    typeof row.active === "boolean" &&
    (typeof row.expires_at === "string" || row.expires_at === null) &&
    typeof row.created_at === "string" &&
    typeof usage === "object" &&
    usage !== null &&
    typeof (usage as Record<string, unknown>).reserved === "number" &&
    typeof (usage as Record<string, unknown>).redeemed === "number"
  );
}

function isVoucherList(value: unknown): value is { vouchers: Voucher[] } {
  return typeof value === "object" &&
    value !== null &&
    "vouchers" in value &&
    Array.isArray(value.vouchers) &&
    value.vouchers.every(isVoucher);
}

function voucherDescription(voucher: Voucher) {
  if (voucher.kind === "gift") return "Oferta — produto gratuito";
  const amount = voucher.discount_type === "percent"
    ? `${voucher.discount_value}% de desconto`
    : `${formatKz(voucher.discount_value ?? 0)} de desconto`;
  return amount;
}

function voucherScope(voucher: Voucher, products: DashboardProduct[]) {
  const product = products.find((item) => item.slug === voucher.product_slug);
  if (!voucher.product_slug) return "Todos os produtos elegíveis";
  return `${product?.title ?? voucher.product_slug}${voucher.variant_id ? ` · ${voucher.variant_id}` : ""}`;
}

function isExpired(voucher: Voucher) {
  return voucher.expires_at !== null && Date.parse(voucher.expires_at) <= Date.now();
}

export default function VoucherManager({ products }: { products: DashboardProduct[] }) {
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [kind, setKind] = useState<"gift" | "discount">("gift");
  const [productSlug, setProductSlug] = useState("");
  const [variantId, setVariantId] = useState("");
  const [discountType, setDiscountType] = useState<"percent" | "fixed">("percent");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const selectedProduct = products.find((product) => product.slug === productSlug);
  const variants = selectedProduct?.data.course?.variants ?? [];

  async function loadVouchers() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/backoffice/vouchers", { cache: "no-store" });
      const result: unknown = await response.json();
      if (!response.ok || !isVoucherList(result)) {
        throw new Error(messageFromApiBody(result, "Não foi possível carregar os vouchers."));
      }
      setVouchers(result.vouchers);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível carregar os vouchers.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadVouchers();
  }, []);

  async function createVoucher(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const payload = {
      code: String(form.get("code") ?? "").trim() || undefined,
      kind,
      productSlug: productSlug || undefined,
      variantId: variantId || undefined,
      discountType: kind === "discount" ? discountType : undefined,
      discountValue: kind === "discount"
        ? discountType === "fixed"
          ? form.get("discountValue")
          : Number(form.get("discountValue"))
        : undefined,
      recipientEmail: String(form.get("recipientEmail") ?? "").trim() || undefined,
      maxUses: Number(form.get("maxUses")),
      expiresAt: String(form.get("expiresAt") ?? "").trim() || undefined,
    };

    try {
      const response = await fetch("/api/backoffice/vouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result: unknown = await response.json();
      if (!response.ok || !isVoucher(result)) {
        throw new Error(messageFromApiBody(result, "Não foi possível criar o voucher."));
      }
      setVouchers((current) => [result, ...current]);
      setNotice(`Voucher criado: ${result.code}. Copie e partilhe com o destinatário.`);
      formElement.reset();
      setProductSlug("");
      setVariantId("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível criar o voucher.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleVoucher(voucher: Voucher) {
    setError("");
    try {
      const response = await fetch(`/api/backoffice/vouchers/${encodeURIComponent(voucher.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !voucher.active }),
      });
      const result: unknown = await response.json();
      if (
        !response.ok ||
        typeof result !== "object" ||
        result === null ||
        typeof (result as Record<string, unknown>).active !== "boolean"
      ) {
        throw new Error(messageFromApiBody(result, "Não foi possível actualizar o voucher."));
      }
      setVouchers((current) => current.map((item) =>
        item.id === voucher.id
          ? { ...item, active: (result as { active: boolean }).active }
          : item,
      ));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível actualizar o voucher.");
    }
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setNotice(`Código ${code} copiado.`);
    } catch {
      setError("Não foi possível copiar o código. Seleccione-o e copie manualmente.");
    }
  }

  return (
    <div>
      <div className="mb-6">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#ae7d32]">Promoções</p>
        <h2 className="mt-2 text-2xl font-bold text-[#302829]">Vouchers</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#716a69]">
          Crie códigos de oferta gratuita ou de desconto. A utilização fica reservada durante o checkout e só é consumida quando a encomenda é confirmada.
        </p>
      </div>

      {error ? <p className="mb-4 rounded-xl bg-[#fff1f0] px-4 py-3 text-sm text-[#a43832]" role="alert">{error}</p> : null}
      {notice ? <p className="mb-4 rounded-xl bg-[#edf4ee] px-4 py-3 text-sm text-[#3e6b4e]" role="status">{notice}</p> : null}

      <section className="rounded-[22px] border border-[#eee9e6] bg-white p-5 sm:p-6">
        <h3 className="text-base font-bold text-[#342c2d]">Criar voucher</h3>
        <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={createVoucher}>
          <label className="grid gap-1.5 text-xs font-semibold text-[#514849]">
            Benefício
            <select
              className="min-h-11 rounded-xl border border-[#e7e1df] bg-white px-3 text-sm"
              onChange={(event) => setKind(event.target.value as "gift" | "discount")}
              value={kind}
            >
              <option value="gift">Oferta gratuita</option>
              <option value="discount">Desconto</option>
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-[#514849]">
            Produto (obrigatório para oferta)
            <select
              className="min-h-11 rounded-xl border border-[#e7e1df] bg-white px-3 text-sm"
              onChange={(event) => {
                setProductSlug(event.target.value);
                setVariantId("");
              }}
              value={productSlug}
            >
              <option value="">Todos os produtos elegíveis</option>
              {products.filter((product) => product.data.checkoutEnabled === true).map((product) => (
                <option key={product.slug} value={product.slug}>{product.title}</option>
              ))}
            </select>
          </label>
          {variants.length > 0 ? (
            <label className="grid gap-1.5 text-xs font-semibold text-[#514849]">
              Variante (opcional)
              <select
                className="min-h-11 rounded-xl border border-[#e7e1df] bg-white px-3 text-sm"
                onChange={(event) => setVariantId(event.target.value)}
                value={variantId}
              >
                <option value="">Todas as variantes</option>
                {variants.map((variant) => (
                  <option key={variant.id} value={variant.id}>{variant.label}</option>
                ))}
              </select>
            </label>
          ) : null}
          {kind === "discount" ? (
            <>
              <label className="grid gap-1.5 text-xs font-semibold text-[#514849]">
                Tipo de desconto
                <select
                  className="min-h-11 rounded-xl border border-[#e7e1df] bg-white px-3 text-sm"
                  onChange={(event) => setDiscountType(event.target.value as "percent" | "fixed")}
                  value={discountType}
                >
                  <option value="percent">Percentagem</option>
                  <option value="fixed">Valor em Kz</option>
                </select>
              </label>
              <label className="grid gap-1.5 text-xs font-semibold text-[#514849]">
                {discountType === "percent" ? "Desconto (%)" : "Desconto (Kz)"}
                {discountType === "fixed" ? (
                  <MoneyInput
                    className="min-h-11 rounded-xl border border-[#e7e1df] px-3 text-sm"
                    min={1}
                    name="discountValue"
                    required
                  />
                ) : (
                  <input
                    className="min-h-11 rounded-xl border border-[#e7e1df] px-3 text-sm"
                    max={99}
                    min={1}
                    name="discountValue"
                    required
                    type="number"
                  />
                )}
              </label>
            </>
          ) : null}
          <label className="grid gap-1.5 text-xs font-semibold text-[#514849]">
            Código (opcional; vazio gera um código)
            <input
              autoComplete="off"
              className="min-h-11 rounded-xl border border-[#e7e1df] px-3 text-sm uppercase"
              maxLength={40}
              name="code"
              placeholder="Ex.: KITADI-OFERTA"
            />
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-[#514849]">
            Limite de utilizações
            <input className="min-h-11 rounded-xl border border-[#e7e1df] px-3 text-sm" defaultValue={1} max={100000} min={1} name="maxUses" required type="number" />
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-[#514849]">
            Email do destinatário (opcional)
            <input className="min-h-11 rounded-xl border border-[#e7e1df] px-3 text-sm" maxLength={254} name="recipientEmail" type="email" />
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-[#514849]">
            Válido até (opcional)
            <input className="min-h-11 rounded-xl border border-[#e7e1df] px-3 text-sm" name="expiresAt" type="date" />
          </label>
          <div className="sm:col-span-2">
            <button className="min-h-11 rounded-full bg-[#510f1d] px-5 text-sm font-semibold text-white disabled:opacity-60" disabled={saving} type="submit">
              {saving ? "A criar…" : "Criar voucher"}
            </button>
          </div>
        </form>
      </section>

      <section className="mt-6 rounded-[22px] border border-[#eee9e6] bg-white p-5 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-[#342c2d]">Códigos existentes</h3>
            <p className="mt-1 text-xs text-[#8b817d]">{vouchers.length} vouchers</p>
          </div>
          <button className="rounded-full border border-[#e7e1df] px-4 py-2 text-xs font-semibold text-[#514849]" onClick={() => void loadVouchers()} type="button">
            Actualizar
          </button>
        </div>
        {loading ? (
          <p className="mt-5 text-sm text-[#716a69]">A carregar vouchers…</p>
        ) : vouchers.length === 0 ? (
          <p className="mt-5 text-sm text-[#716a69]">Ainda não foram criados vouchers.</p>
        ) : (
          <div className="mt-4 divide-y divide-[#f0ecea]">
            {vouchers.map((voucher) => (
              <article className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between" key={voucher.id}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="rounded-lg bg-[#f7f3f0] px-2.5 py-1 font-mono text-sm font-bold text-[#510f1d]">{voucher.code}</code>
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${voucher.active && !isExpired(voucher) ? "bg-[#edf4ee] text-[#52765e]" : "bg-[#f1edeb] text-[#786e6b]"}`}>
                      {isExpired(voucher) ? "Expirado" : voucher.active ? "Activo" : "Inactivo"}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[#4a4141]">{voucherDescription(voucher)}</p>
                  <p className="mt-1 text-xs text-[#817773]">
                    {voucherScope(voucher, products)}
                    {voucher.recipient_email ? ` · ${voucher.recipient_email}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-[#817773]">
                    Utilizações: {voucher.usage.redeemed}/{voucher.max_uses}
                    {voucher.usage.reserved ? ` · ${voucher.usage.reserved} em checkout` : ""}
                    {voucher.expires_at ? ` · até ${new Date(voucher.expires_at).toLocaleDateString("pt-PT")}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button className="rounded-full border border-[#e7e1df] px-4 py-2 text-xs font-semibold text-[#514849]" onClick={() => void copyCode(voucher.code)} type="button">
                    Copiar código
                  </button>
                  <button
                    className="rounded-full border border-[#e7e1df] px-4 py-2 text-xs font-semibold text-[#514849] disabled:opacity-50"
                    disabled={isExpired(voucher)}
                    onClick={() => void toggleVoucher(voucher)}
                    type="button"
                  >
                    {voucher.active ? "Desactivar" : "Activar"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
