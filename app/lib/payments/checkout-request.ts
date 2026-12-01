import type { CheckoutRequestItem } from "./checkout-pricing";

type CheckoutRequestResult =
  | { ok: true; items: CheckoutRequestItem[] }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(value: unknown, maxLength: number) {
  return typeof value === "string" && value.trim().length <= maxLength
    ? value.trim()
    : null;
}

export function parseCheckoutItems(body: Record<string, unknown>): CheckoutRequestResult {
  const requestedItems = Array.isArray(body.items) ? body.items : null;
  const items: CheckoutRequestItem[] = [];

  if (requestedItems) {
    if (requestedItems.length < 1 || requestedItems.length > 6) {
      return { ok: false, error: "O carrinho precisa de ter entre 1 e 6 produtos." };
    }

    for (const item of requestedItems) {
      if (!isRecord(item)) {
        return { ok: false, error: "Verifique os produtos do carrinho antes de continuar." };
      }
      const slug = readString(item.courseSlug, 100);
      if (!slug) {
        return { ok: false, error: "Verifique os produtos do carrinho antes de continuar." };
      }
      items.push({ slug, variantId: readString(item.variantId, 40) });
    }
  } else {
    const slug = readString(body.courseSlug, 100);
    if (!slug) {
      return { ok: false, error: "Verifique o curso e os dados de contacto antes de continuar." };
    }
    items.push({ slug, variantId: readString(body.variantId, 40) });
  }

  if (new Set(items.map((item) => item.slug)).size !== items.length) {
    return { ok: false, error: "Cada produto entra uma vez no carrinho." };
  }

  return { ok: true, items };
}
