import "server-only";

import { createSupabaseAdminClient } from "../supabase/admin";
import type { VoucherPricingRule } from "./voucher-pricing";

export type VoucherRecord = VoucherPricingRule & {
  id: string;
  code: string;
  recipientEmail: string | null;
  maxUses: number;
  active: boolean;
  expiresAt: string | null;
};

export class VoucherUnavailableError extends Error {
  constructor() {
    super("voucher_unavailable");
    this.name = "VoucherUnavailableError";
  }
}

function fromDatabase(row: Record<string, unknown>): VoucherRecord {
  return {
    id: String(row.id),
    code: String(row.code),
    kind: row.kind === "gift" ? "gift" : "discount",
    discountType: row.discount_type === "percent" || row.discount_type === "fixed"
      ? row.discount_type
      : null,
    discountValue: typeof row.discount_value === "number" ? row.discount_value : null,
    productSlug: typeof row.product_slug === "string" ? row.product_slug : null,
    variantId: typeof row.variant_id === "string" ? row.variant_id : null,
    recipientEmail: typeof row.recipient_email === "string" ? row.recipient_email : null,
    maxUses: Number(row.max_uses),
    active: row.active === true,
    expiresAt: typeof row.expires_at === "string" ? row.expires_at : null,
  };
}

export async function getVoucherByCode(code: string) {
  const { data, error } = await createSupabaseAdminClient()
    .from("vouchers")
    .select("id,code,kind,discount_type,discount_value,product_slug,variant_id,recipient_email,max_uses,active,expires_at")
    .eq("code", code.trim().toUpperCase())
    .maybeSingle();

  if (error) {
    console.error("[vouchers] lookup failed", error.code);
    throw new Error("Não foi possível validar o voucher.");
  }

  return data ? fromDatabase(data) : null;
}

export async function getVoucherUsage(voucherId: string) {
  const { data, error } = await createSupabaseAdminClient()
    .from("voucher_redemptions")
    .select("status")
    .eq("voucher_id", voucherId)
    .in("status", ["reserved", "redeemed"]);

  if (error) {
    console.error("[vouchers] usage lookup failed", error.code);
    throw new Error("Não foi possível consultar a utilização do voucher.");
  }

  const rows = data ?? [];
  return {
    total: rows.length,
    redeemed: rows.filter((row) => row.status === "redeemed").length,
    reserved: rows.filter((row) => row.status === "reserved").length,
  };
}

export function voucherIsAvailable(voucher: VoucherRecord, email: string) {
  return voucher.active &&
    (!voucher.expiresAt || Date.parse(voucher.expiresAt) > Date.now()) &&
    (!voucher.recipientEmail ||
      voucher.recipientEmail.trim().toLowerCase() === email.trim().toLowerCase());
}

export async function reserveVoucherRedemption(input: {
  code: string;
  reference: string;
  email: string;
  discountAmountKz: number;
  subtotalKz: number;
}) {
  const { data, error } = await createSupabaseAdminClient().rpc(
    "reserve_voucher_redemption",
    {
      p_code: input.code.trim().toUpperCase(),
      p_payment_reference: input.reference,
      p_customer_email: input.email.trim().toLowerCase(),
      p_discount_amount_kz: input.discountAmountKz,
      p_subtotal_kz: input.subtotalKz,
    },
  );

  if (error) {
    if (error.message.includes("voucher_unavailable")) {
      throw new VoucherUnavailableError();
    }
    console.error("[vouchers] reservation failed", error.code);
    throw new Error("Não foi possível reservar o voucher.");
  }
  if (typeof data !== "string") {
    throw new Error("A reserva do voucher não devolveu um identificador válido.");
  }
  return data;
}

export async function releaseVoucherRedemption(reference: string) {
  const { error } = await createSupabaseAdminClient()
    .from("voucher_redemptions")
    .update({ status: "released" })
    .eq("payment_reference", reference)
    .eq("status", "reserved");

  if (error) {
    console.error("[vouchers] reservation release failed", error.code);
    throw new Error("Não foi possível libertar a reserva do voucher.");
  }
}
