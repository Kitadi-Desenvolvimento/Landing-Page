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

test("percentage discounts round once to cents and allocate the exact amount", () => {
  const result = calculateVoucherPrice(
    {
      kind: "discount",
      discountType: "percent",
      discountValue: 15,
      productSlug: null,
      variantId: null,
    },
    [
      { slug: "course-a", variantId: "standard", amountKz: 10.01 },
      { slug: "course-b", variantId: "default", amountKz: 5 },
    ],
  );

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.price.lines.map((line) => line.amountKz), [8.5, 4.26]);
  assert.equal(result.price.discountAmountKz, 2.25);
  assert.equal(result.price.amountKz, 12.76);
});

test("fixed discounts accept cents and preserve line totals", () => {
  const result = calculateVoucherPrice(
    {
      kind: "discount",
      discountType: "fixed",
      discountValue: 0.3,
      productSlug: null,
      variantId: null,
    },
    [
      { slug: "course-a", variantId: "standard", amountKz: 1 },
      { slug: "course-b", variantId: "default", amountKz: 2 },
    ],
  );

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.price.lines.map((line) => line.amountKz), [0.9, 1.8]);
  assert.equal(result.price.discountAmountKz, 0.3);
  assert.equal(result.price.amountKz, 2.7);
});
