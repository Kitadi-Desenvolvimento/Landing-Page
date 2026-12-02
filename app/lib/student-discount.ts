import { discountKzAmount, formatKzAmount } from "./money.ts";

export function studentDiscountPercent(amountKz: number) {
  return amountKz >= 50_000 ? 25 : 15;
}

export function studentDiscountedAmount(amountKz: number) {
  return discountKzAmount(amountKz, studentDiscountPercent(amountKz));
}

export function formatStudentPrice(amountKz: number) {
  return formatKzAmount(amountKz);
}
