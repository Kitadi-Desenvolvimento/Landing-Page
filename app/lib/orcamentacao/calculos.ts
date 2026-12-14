export const categoriasOrcamento = [
  "facilitadores",
  "merchandising",
  "logistica",
] as const;

export type CategoriaOrcamento = (typeof categoriasOrcamento)[number];

export const nomesCategoriasOrcamento: Record<CategoriaOrcamento, string> = {
  facilitadores: "Facilitadores",
  merchandising: "Merchandising",
  logistica: "Custos Logísticos",
};

const escalaPercentagem = 10_000;
const divisorPercentagem = 100 * escalaPercentagem;
const escalaQuantidade = 10_000;

function arredondarDivisao(numerador: bigint, divisor: bigint) {
  return (numerador + divisor / BigInt(2)) / divisor;
}

function numeroSeguro(value: bigint) {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new RangeError("O cálculo excede o limite monetário permitido.");
  return parsed;
}

export function parseQuantidadeEscalada(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const normalized = String(value).trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,4})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const units = BigInt(whole) * BigInt(escalaQuantidade) +
    BigInt(fraction.padEnd(4, "0") || "0");
  if (units <= BigInt(0) || units > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(units);
}

export function quantidadeEscaladaParaTexto(units: number) {
  if (!Number.isSafeInteger(units) || units <= 0) throw new RangeError("A quantidade deve ser positiva.");
  const whole = Math.floor(units / escalaQuantidade);
  const fraction = String(units % escalaQuantidade).padStart(4, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : String(whole);
}

export function parsePercentagemEscalada(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const normalized = String(value).trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,4})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const units = BigInt(whole) * BigInt(escalaPercentagem) +
    BigInt(fraction.padEnd(4, "0") || "0");
  return units <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(units) : null;
}

export function percentagemEscaladaParaTexto(units: number) {
  if (!Number.isSafeInteger(units) || units < 0) throw new RangeError("A percentagem não é válida.");
  const whole = Math.floor(units / escalaPercentagem);
  const fraction = String(units % escalaPercentagem).padStart(4, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : String(whole);
}

export function calcularSubtotalItem(precoUnitarioCentimos: number, quantidade: unknown) {
  const quantidadeEscalada = parseQuantidadeEscalada(quantidade);
  if (!Number.isSafeInteger(precoUnitarioCentimos) || precoUnitarioCentimos < 0 || quantidadeEscalada === null) {
    throw new RangeError("O preço e a quantidade do item têm de ser valores válidos.");
  }
  return numeroSeguro(arredondarDivisao(
    BigInt(precoUnitarioCentimos) * BigInt(quantidadeEscalada),
    BigInt(escalaQuantidade),
  ));
}

export function calcularValorPercentual(valorBaseCentimos: number, percentagem: unknown) {
  const percentagemEscalada = parsePercentagemEscalada(percentagem);
  if (!Number.isSafeInteger(valorBaseCentimos) || valorBaseCentimos < 0 || percentagemEscalada === null) {
    throw new RangeError("A base ou a percentagem não é válida.");
  }
  return numeroSeguro(arredondarDivisao(
    BigInt(valorBaseCentimos) * BigInt(percentagemEscalada),
    BigInt(divisorPercentagem),
  ));
}

export function calcularOrcamento(
  itens: { categoria: CategoriaOrcamento; precoUnitarioCentimos: number; quantidade: unknown }[],
  percentagemDespesasExtras: unknown,
) {
  const totais: Record<CategoriaOrcamento, number> = {
    facilitadores: 0,
    merchandising: 0,
    logistica: 0,
  };
  for (const item of itens) {
    const subtotal = calcularSubtotalItem(item.precoUnitarioCentimos, item.quantidade);
    totais[item.categoria] = numeroSeguro(BigInt(totais[item.categoria]) + BigInt(subtotal));
  }
  const subtotalBase = numeroSeguro(
    BigInt(totais.facilitadores) + BigInt(totais.merchandising) + BigInt(totais.logistica),
  );
  const despesasExtras = calcularValorPercentual(subtotalBase, percentagemDespesasExtras);
  return {
    ...totais,
    subtotalBase,
    despesasExtras,
    valorTotal: numeroSeguro(BigInt(subtotalBase) + BigInt(despesasExtras)),
  };
}

export function calcularDisponivelFinanceiro(
  valorBrutoCentimos: number,
  impostos: { valorCentimos: number; efeito: "deducao" | "acrescimo" }[],
) {
  if (!Number.isSafeInteger(valorBrutoCentimos) || valorBrutoCentimos < 0) {
    throw new RangeError("O valor bruto não é válido.");
  }
  const total = impostos.reduce((value, imposto) => {
    if (!Number.isSafeInteger(imposto.valorCentimos) || imposto.valorCentimos < 0) {
      throw new RangeError("O valor fiscal não é válido.");
    }
    return value + (imposto.efeito === "deducao" ? -imposto.valorCentimos : imposto.valorCentimos);
  }, valorBrutoCentimos);
  if (!Number.isSafeInteger(total)) throw new RangeError("O valor disponível excede o limite permitido.");
  return total;
}
