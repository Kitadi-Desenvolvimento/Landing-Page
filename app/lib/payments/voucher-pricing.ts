import { minorUnitsToKz, parseKzMinorUnits } from "../money.ts";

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
  const amountMinorUnits: number[] = [];
  for (const line of lines) {
    const amount = parseKzMinorUnits(line.amountKz);
    if (amount === null || amount < 0) {
      return { ok: false, reason: "not_applicable" };
    }
    amountMinorUnits.push(amount);
  }
  const eligible = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) =>
      (!voucher.productSlug || line.slug === voucher.productSlug) &&
      (!voucher.variantId || line.variantId === voucher.variantId),
    );
  const eligibleSubtotalMinorUnits = eligible.reduce(
    (sum, item) => sum + amountMinorUnits[item.index],
    0,
  );
  const originalAmountMinorUnits = amountMinorUnits.reduce((sum, amount) => sum + amount, 0);

  if (
    !Number.isSafeInteger(eligibleSubtotalMinorUnits) ||
    !Number.isSafeInteger(originalAmountMinorUnits) ||
    eligibleSubtotalMinorUnits <= 0
  ) {
    return { ok: false, reason: "not_applicable" };
  }

  let discountMinorUnits: number;
  if (voucher.kind === "gift") {
    discountMinorUnits = eligibleSubtotalMinorUnits;
  } else if (
    voucher.discountType === "percent" &&
    voucher.discountValue !== null &&
    Number.isSafeInteger(voucher.discountValue)
  ) {
    discountMinorUnits = Number(
      (BigInt(eligibleSubtotalMinorUnits) * BigInt(voucher.discountValue) + BigInt(50)) /
      BigInt(100),
    );
  } else if (voucher.discountType === "fixed" && voucher.discountValue !== null) {
    const fixedMinorUnits = parseKzMinorUnits(voucher.discountValue);
    if (fixedMinorUnits === null) return { ok: false, reason: "not_applicable" };
    discountMinorUnits = Math.min(eligibleSubtotalMinorUnits, fixedMinorUnits);
  } else {
    return { ok: false, reason: "not_applicable" };
  }

  if (!Number.isSafeInteger(discountMinorUnits) || discountMinorUnits <= 0) {
    return { ok: false, reason: "not_applicable" };
  }

  const allocations = new Map<number, number>();
  let allocated = 0;
  for (const { index } of eligible) {
    const lineMinorUnits = amountMinorUnits[index];
    const share = Number(
      BigInt(discountMinorUnits) * BigInt(lineMinorUnits) /
      BigInt(eligibleSubtotalMinorUnits),
    );
    allocations.set(index, share);
    allocated += share;
  }

  for (const { index } of eligible) {
    if (allocated >= discountMinorUnits) break;
    const current = allocations.get(index) ?? 0;
    const lineMinorUnits = amountMinorUnits[index];
    if (current < lineMinorUnits) {
      allocations.set(index, current + 1);
      allocated += 1;
    }
  }

  const pricedLines = lines.map((line, index) => ({
    ...line,
    amountKz: minorUnitsToKz(amountMinorUnits[index] - (allocations.get(index) ?? 0)),
  }));
  const totalMinorUnits = originalAmountMinorUnits - discountMinorUnits;

  return {
    ok: true,
    price: {
      lines: pricedLines,
      originalAmountKz: minorUnitsToKz(originalAmountMinorUnits),
      discountAmountKz: minorUnitsToKz(discountMinorUnits),
      amountKz: minorUnitsToKz(totalMinorUnits),
    },
  };
}
