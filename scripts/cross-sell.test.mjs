import assert from "node:assert/strict";
import test from "node:test";
import { resolveCrossSell } from "../app/lib/cross-sell.ts";

const entry = (slug, title, tagline = "") => ({
  slug, title, tagline, image: "/cover.png",
  variants: [{ id: "default", label: "Compra", amountKz: 5950 }],
});

test("recommends the January guide for O Negócio é Meu ahead of unrelated products", () => {
  const source = entry("o-negocio-e-meu", "O Negócio é Meu!");
  const other = entry("outro-produto", "Outro produto");
  const guide = entry("janeiro-comeca-em-novembro", "Janeiro Começa em Novembro");
  const offers = resolveCrossSell(source, [source, other, guide]);
  assert.equal(offers[0].slug, guide.slug);
  assert.match(offers[0].reason, /rendimentos.*despesas.*Janeiro/);
  assert.equal(new Set(offers.map((offer) => offer.slug)).size, offers.length);
});

test("preserves configured recommendations and normalizes fallback descriptions", () => {
  const source = { ...entry("principal", "Principal"), crossSell: [{ slug: "outro", reason: "Razão própria." }] };
  const other = entry("outro", "Outro");
  const fallback = entry("guia", "Guia", "Planeie\nas suas despesas!");
  const offers = resolveCrossSell(source, [source, other, fallback]);
  assert.equal(offers[0].reason, "Razão própria.");
  assert.equal(offers[1].reason, "Planeie as suas despesas!");
});
