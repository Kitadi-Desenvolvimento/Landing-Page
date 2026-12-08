import test from "node:test";
import assert from "node:assert/strict";
import { parseWaitlistInput } from "../app/lib/waitlist-input.ts";
import { offersPublicCheckout } from "../app/course-data.ts";

test("validates and normalizes waitlist registrations", () => {
  assert.deepEqual(parseWaitlistInput({ productSlug: "desafio-aprendiz", name: " Ana ", phone: "+244 912 345 678", email: " ANA@EXAMPLE.COM " }), {
    productSlug: "desafio-aprendiz", name: "Ana", phone: "+244 912 345 678", email: "ana@example.com",
  });
  assert.equal(parseWaitlistInput({ productSlug: "desafio-aprendiz", name: "Ana", phone: "abc", email: "ana@example.com" }), null);
  assert.equal(parseWaitlistInput({ productSlug: "desafio-aprendiz", name: "Ana", phone: "------", email: "ana@example.com" }), null);
  assert.equal(parseWaitlistInput({ productSlug: "desafio-aprendiz", name: "Ana", phone: "123456", email: "invalid" }), null);
  assert.equal(parseWaitlistInput({ productSlug: "../other", name: "Ana", phone: "123456", email: "ana@example.com" }), null);
});

test("waitlist products cannot use public checkout", () => {
  assert.equal(offersPublicCheckout({ checkoutEnabled: true, waitlistEnabled: true, priceAmount: 1000 }), false);
  assert.equal(offersPublicCheckout({ checkoutEnabled: true, priceAmount: 1000 }), true);
});
