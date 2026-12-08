import test from "node:test";
import assert from "node:assert/strict";
import { productDateLabel } from "../app/lib/product-date-label.ts";

test("only date labels appear as product ribbons", () => {
  for (const label of ["Lista de espera", "Consultoria privada", "Presencial", "15 dias", "Ebook", "Edição 3"]) {
    assert.equal(productDateLabel(label), null);
  }
  for (const label of ["16 Jan 2027", "16 de Janeiro de 2027", "16/01/2027", "2027-01-16", "2 março"]) {
    assert.equal(productDateLabel(label), label);
  }
});
