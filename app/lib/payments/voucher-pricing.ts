export type VoucherPricingLine = {
  slug: string;
  variantId: string;
  amountKz: number;
};

export type VoucherPricingRule = {
  kind: "gift" | "discount";
  discountType: "percent" | "fixed" | null;
  discountValue: number | null;
  productSlug: string | null;
  variantId: string | null;
};

export type VoucherPrice = {
  lines: VoucherPricingLine[];
  originalAmountKz: number;
  discountAmountKz: number;
  amountKz: number;
};

export type VoucherPriceResult =
  | { ok: true; price: VoucherPrice }
  | { ok: false; reason: "not_applicable" };

export function calculateVoucherPrice(
  voucher: VoucherPricingRule,
  lines: VoucherPricingLine[],
): VoucherPriceResult {
  const eligible = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) =>
      (!voucher.productSlug || line.slug === voucher.productSlug) &&
      (!voucher.variantId || line.variantId === voucher.variantId),
    );
  const eligibleSubtotal = eligible.reduce((sum, item) => sum + item.line.amountKz, 0);
  const originalAmountKz = lines.reduce((sum, line) => sum + line.amountKz, 0);

  if (eligibleSubtotal <= 0) return { ok: false, reason: "not_applicable" };

  let discountAmountKz: number;
  if (voucher.kind === "gift") {
    discountAmountKz = eligibleSubtotal;
  } else if (voucher.discountType === "percent" && voucher.discountValue !== null) {
    discountAmountKz = Math.round(eligibleSubtotal * voucher.discountValue / 100);
  } else if (voucher.discountType === "fixed" && voucher.discountValue !== null) {
    discountAmountKz = Math.min(eligibleSubtotal, voucher.discountValue);
  } else {
    return { ok: false, reason: "not_applicable" };
  }

  if (!Number.isSafeInteger(discountAmountKz) || discountAmountKz <= 0) {
    return { ok: false, reason: "not_applicable" };
  }

  const allocations = new Map<number, number>();
  let allocated = 0;
  for (const { line, index } of eligible) {
    const share = Math.floor(discountAmountKz * line.amountKz / eligibleSubtotal);
    allocations.set(index, share);
    allocated += share;
  }

  for (const { line, index } of eligible) {
    if (allocated >= discountAmountKz) break;
    const current = allocations.get(index) ?? 0;
    if (current < line.amountKz) {
      allocations.set(index, current + 1);
      allocated += 1;
    }
  }

  const pricedLines = lines.map((line, index) => ({
    ...line,
    amountKz: line.amountKz - (allocations.get(index) ?? 0),
  }));
  const amountKz = pricedLines.reduce((sum, line) => sum + line.amountKz, 0);

  return {
    ok: true,
    price: {
      lines: pricedLines,
      originalAmountKz,
      discountAmountKz,
      amountKz,
    },
  };
}
