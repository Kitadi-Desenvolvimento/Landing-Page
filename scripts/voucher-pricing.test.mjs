import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateVoucherPrice } from "../app/lib/payments/voucher-pricing.ts";

test("gift vouchers make only the targeted product variant free", () => {
  const result = calculateVoucherPrice(
    {
      kind: "gift",
      discountType: null,
      discountValue: null,
      productSlug: "course-a",
      variantId: "standard",
    },
    [
      { slug: "course-a", variantId: "standard", amountKz: 10_000 },
      { slug: "course-a", variantId: "premium", amountKz: 15_000 },
      { slug: "course-b", variantId: "default", amountKz: 5_000 },
    ],
  );

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.price.lines.map((line) => line.amountKz), [0, 15_000, 5_000]);
  assert.equal(result.price.originalAmountKz, 30_000);
  assert.equal(result.price.discountAmountKz, 10_000);
  assert.equal(result.price.amountKz, 20_000);
});

test("fixed discounts are allocated across eligible lines without changing other lines", () => {
  const result = calculateVoucherPrice(
    {
      kind: "discount",
      discountType: "fixed",
      discountValue: 6_000,
      productSlug: "course-a",
      variantId: null,
    },
    [
      { slug: "course-a", variantId: "standard", amountKz: 10_000 },
      { slug: "course-a", variantId: "premium", amountKz: 5_000 },
      { slug: "course-b", variantId: "default", amountKz: 7_000 },
    ],
  );

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.price.lines.map((line) => line.amountKz), [6_000, 3_000, 7_000]);
  assert.equal(result.price.discountAmountKz, 6_000);
  assert.equal(result.price.amountKz, 16_000);
});

test("fixed discounts are capped at the eligible subtotal", () => {
  const result = calculateVoucherPrice(
    {
      kind: "discount",
      discountType: "fixed",
      discountValue: 20_000,
      productSlug: "course-a",
      variantId: null,
    },
    [
      { slug: "course-a", variantId: "standard", amountKz: 9_000 },
      { slug: "course-b", variantId: "default", amountKz: 4_000 },
    ],
  );

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.price.lines.map((line) => line.amountKz), [0, 4_000]);
  assert.equal(result.price.discountAmountKz, 9_000);
  assert.equal(result.price.amountKz, 4_000);
});

test("vouchers with no eligible product are rejected", () => {
  assert.deepEqual(
    calculateVoucherPrice(
      {
        kind: "gift",
        discountType: null,
        discountValue: null,
        productSlug: "course-a",
        variantId: null,
      },
      [{ slug: "course-b", variantId: "default", amountKz: 10_000 }],
    ),
    { ok: false, reason: "not_applicable" },
  );
});
