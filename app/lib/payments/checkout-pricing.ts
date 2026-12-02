import "server-only";

import { offersPublicCheckout } from "../../course-data";
import { getPublishedProductBySlug } from "../products";
import { studentDiscountedAmount, studentDiscountPercent } from "../student-discount";
import { parseKzMinorUnits } from "../money";

export type CheckoutRequestItem = {
  slug: string;
  variantId: string | null;
};

export type CheckoutLine = {
  slug: string;
  title: string;
  variantId: string;
  variantLabel: string;
  edition: string | null;
  originalAmountKz: number;
  amountKz: number;
  discountPercent: number | null;
};

export async function priceCheckoutLines(
  requests: CheckoutRequestItem[],
  applyStudentDiscount: boolean,
): Promise<CheckoutLine[] | null> {
  const lines: CheckoutLine[] = [];

  for (const request of requests) {
    const product = await getPublishedProductBySlug(request.slug);
    if (!product || !offersPublicCheckout(product.data)) return null;

    const course = product.data.course;
    const variant = course
      ? request.variantId
        ? course.variants.find((item) => item.id === request.variantId) ?? null
        : course.variants[0] ?? null
      : null;
    if (course && !variant) return null;
    if (!course && request.variantId !== null && request.variantId !== "default") return null;

    const originalAmountKz = course ? variant?.priceAmount : product.data.priceAmount;
    if (
      originalAmountKz === undefined ||
      parseKzMinorUnits(originalAmountKz) === null ||
      originalAmountKz <= 0
    ) {
      return null;
    }

    lines.push({
      slug: product.slug,
      title: product.data.title,
      variantId: variant?.id ?? "default",
      variantLabel: variant?.label ?? "Compra",
      edition: product.data.edition?.trim() || null,
      originalAmountKz,
      amountKz: applyStudentDiscount
        ? studentDiscountedAmount(originalAmountKz)
        : originalAmountKz,
      discountPercent: applyStudentDiscount
        ? studentDiscountPercent(originalAmountKz)
        : null,
    });
  }

  return lines;
}
