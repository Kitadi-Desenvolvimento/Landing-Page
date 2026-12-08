import { sumKzAmounts } from "./money.ts";

export function crossSellTotal(
  baseAmount: number,
  offers: { amountKz: number }[],
  priceOf: (amount: number) => number,
  quote: { amountKz: number } | null,
) {
  return quote?.amountKz ?? sumKzAmounts([baseAmount, ...offers.map((offer) => priceOf(offer.amountKz))]);
}
