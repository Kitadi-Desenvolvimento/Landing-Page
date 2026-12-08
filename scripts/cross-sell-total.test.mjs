import assert from "node:assert/strict";
import test from "node:test";
import { crossSellTotal } from "../app/lib/cross-sell-total.ts";
import { studentDiscountedAmount } from "../app/lib/student-discount.ts";

test("cross-sell total preserves the base when skipped and adds selected offers", () => {
  const normal = (amount) => amount;
  assert.equal(crossSellTotal(185500, [], normal, null), 185500);
  assert.equal(crossSellTotal(185500, [{ amountKz: 5950 }], normal, null), 191450);
  assert.equal(crossSellTotal(185500, [{ amountKz: 5950 }, { amountKz: 100.25 }], normal, null), 191550.25);
});

test("cross-sell totals respect student prices and recalculated vouchers", () => {
  assert.equal(crossSellTotal(139125, [{ amountKz: 5950 }], studentDiscountedAmount, null), 144182.5);
  assert.equal(crossSellTotal(185500, [{ amountKz: 5950 }], (amount) => amount, { amountKz: 190450 }), 190450);
  assert.equal(crossSellTotal(185500, [], (amount) => amount, { amountKz: 0 }), 0);
});
