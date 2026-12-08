import assert from "node:assert/strict";
import test from "node:test";
import { courses, getWhatsAppHref, kitadiWhatsAppNumber, productListings } from "../app/course-data.ts";
import { makeProductData } from "../app/lib/product-input.ts";

test("editing a product without a poster does not turn its image into one", () => {
  const course = courses.find((item) => item.slug === "bussola-do-kitadi");
  const listing = productListings.find((item) => item.slug === "bussola-do-kitadi");
  assert.ok(course);
  assert.ok(listing);
  const input = {
    title: listing.title, category: listing.category, shortName: listing.shortName,
    tagline: listing.tagline, image: listing.image, statusLabel: listing.statusLabel,
    modality: listing.modality, edition: "", published: true, checkoutEnabled: false,
    waitlistEnabled: true, priceAmount: course.priceAmount,
    variants: course.variants.map(({ id, priceAmount }) => ({ id, priceAmount })),
    crossSell: [],
  };
  const updated = makeProductData(input, { ...listing, course });
  assert.equal(updated.coverImage, undefined);
  assert.equal(updated.course.coverImage, undefined);

  const withPoster = makeProductData(input, { ...listing, coverImage: "/poster.jpg", course: { ...course, coverImage: "/poster.jpg" } });
  assert.equal(withPoster.coverImage, "/poster.jpg");
  assert.equal(withPoster.course.coverImage, "/poster.jpg");
});

test("Bússola offers the commercial WhatsApp contact", () => {
  const listing = productListings.find((item) => item.slug === "bussola-do-kitadi");
  assert.ok(listing);
  assert.equal(listing.whatsappCta, true);
  const href = new URL(getWhatsAppHref(listing));
  assert.equal(href.hostname, "wa.me");
  assert.equal(href.pathname, `/${kitadiWhatsAppNumber}`);
  assert.match(href.searchParams.get("text"), /Bússola do Kitadi/);
});
