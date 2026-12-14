import assert from "node:assert/strict";
import test from "node:test";
import {
  calcularDisponivelFinanceiro,
  calcularOrcamento,
  calcularSubtotalItem,
  calcularValorPercentual,
  parsePercentagemEscalada,
  parseQuantidadeEscalada,
} from "../app/lib/orcamentacao/calculos.ts";

const kz = (value) => Math.round(value * 100);

test("calcula os subtotais do CSV sem perder cêntimos nem quantidades fraccionadas", () => {
  assert.equal(calcularSubtotalItem(kz(275_808.75), "1"), kz(275_808.75));
  assert.equal(calcularSubtotalItem(kz(1_000_000), "1,0"), kz(1_000_000));
  assert.equal(calcularSubtotalItem(kz(1_500), "60"), kz(90_000));
  assert.equal(calcularSubtotalItem(kz(10), "0,125"), kz(1.25));
});

test("calcula categorias, subtotal e despesas extras sobre o subtotal base", () => {
  const result = calcularOrcamento([
    { categoria: "facilitadores", precoUnitarioCentimos: kz(1_000_000), quantidade: "1" },
    { categoria: "merchandising", precoUnitarioCentimos: kz(10_000), quantidade: "67" },
    { categoria: "merchandising", precoUnitarioCentimos: kz(3_500), quantidade: "60" },
    { categoria: "merchandising", precoUnitarioCentimos: kz(1_500), quantidade: "60" },
    { categoria: "merchandising", precoUnitarioCentimos: kz(4_600), quantidade: "60" },
    { categoria: "merchandising", precoUnitarioCentimos: kz(4_900), quantidade: "60" },
    { categoria: "merchandising", precoUnitarioCentimos: kz(7_500), quantidade: "60" },
    { categoria: "merchandising", precoUnitarioCentimos: kz(980), quantidade: "24" },
    { categoria: "merchandising", precoUnitarioCentimos: kz(5_000), quantidade: "60" },
    { categoria: "merchandising", precoUnitarioCentimos: kz(275_808.75), quantidade: "1" },
    { categoria: "logistica", precoUnitarioCentimos: kz(12_044_348), quantidade: "1" },
    { categoria: "logistica", precoUnitarioCentimos: kz(1_539_000), quantidade: "1" },
    { categoria: "logistica", precoUnitarioCentimos: kz(500_000), quantidade: "1" },
    { categoria: "logistica", precoUnitarioCentimos: kz(60_000), quantidade: "1" },
    { categoria: "logistica", precoUnitarioCentimos: kz(500_000), quantidade: "1" },
    { categoria: "logistica", precoUnitarioCentimos: kz(100_000), quantidade: "1" },
  ], "15");

  assert.deepEqual(result, {
    facilitadores: kz(1_000_000),
    merchandising: kz(2_589_328.75),
    logistica: kz(14_743_348),
    subtotalBase: kz(18_332_676.75),
    despesasExtras: kz(2_749_901.51),
    valorTotal: kz(21_082_578.26),
  });
});

test("aplica zero e percentagens configuráveis com arredondamento a cêntimos", () => {
  assert.equal(parsePercentagemEscalada("0"), 0);
  assert.equal(parsePercentagemEscalada("12,375"), 123_750);
  assert.equal(calcularValorPercentual(kz(20_000_000), "15"), kz(3_000_000));
  assert.equal(calcularValorPercentual(1, "50"), 1);
});

test("a componente fiscal calcula disponível com os valores das regras ou com valores manuais", () => {
  const bruto = kz(5_347_593.58);
  const retencao = calcularValorPercentual(bruto, "6.5");
  assert.equal(retencao, kz(347_593.58));
  assert.equal(calcularDisponivelFinanceiro(bruto, [
    { valorCentimos: retencao, efeito: "deducao" },
    { valorCentimos: kz(350_000), efeito: "deducao" },
  ]), kz(4_650_000));
});

test("regras fiscais configuradas usam o total operacional ou a base fixa guardada", () => {
  const totalOperacional = kz(1_000_000);
  const iva = calcularValorPercentual(totalOperacional, "14");
  const retencao = calcularValorPercentual(kz(200_000), "5");

  assert.equal(iva, kz(140_000));
  assert.equal(retencao, kz(10_000));
  assert.equal(calcularDisponivelFinanceiro(totalOperacional, [
    { valorCentimos: iva, efeito: "acrescimo" },
    { valorCentimos: retencao, efeito: "deducao" },
  ]), kz(1_130_000));
});

test("recusa quantidades, percentagens e montantes inválidos", () => {
  assert.equal(parseQuantidadeEscalada("0"), null);
  assert.equal(parseQuantidadeEscalada("-1"), null);
  assert.equal(parseQuantidadeEscalada("1,12345"), null);
  assert.equal(parsePercentagemEscalada("-1"), null);
  assert.throws(() => calcularSubtotalItem(-1, "1"), /valores válidos/);
  assert.throws(() => calcularOrcamento([], "não é número"), /base ou a percentagem/);
});
