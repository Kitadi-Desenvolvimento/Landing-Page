import assert from "node:assert/strict";
import { test } from "node:test";
import {
  discountKzAmount,
  formatKzInput,
  minorUnitsToKz,
  minorUnitsToKzDecimal,
  parseKzMinorUnits,
  sumKzAmounts,
} from "../app/lib/money.ts";

test("parses Angolan decimal and thousands separators into exact cents", () => {
  assert.equal(parseKzMinorUnits("2 006 304,30"), 200_630_430);
  assert.equal(parseKzMinorUnits("2.006.304,30"), 200_630_430);
  assert.equal(parseKzMinorUnits("2006304.30"), 200_630_430);
  assert.equal(parseKzMinorUnits("2 006 304"), 200_630_400);
});

test("formats money without losing cents", () => {
  assert.equal(minorUnitsToKzDecimal(200_630_430), "2006304.30");
  assert.equal(minorUnitsToKz(200_630_430), 2_006_304.3);
  assert.match(formatKzInput(200_630_430), /2.006.304,30/);
});

test("sums and discounts use integer cents", () => {
  assert.equal(sumKzAmounts([0.1, 0.2]), 0.3);
  assert.equal(discountKzAmount(1.05, 15), 0.89);
});

test("rejects malformed, ambiguous, and more-than-two-decimal inputs", () => {
  for (const value of ["", "2.00.30", "2,000,30", "2,006304,301", "2 0 06 304", "abc", "-1,00"]) {
    assert.equal(parseKzMinorUnits(value), null, value);
  }
});

