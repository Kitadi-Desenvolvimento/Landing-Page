import { NextResponse } from "next/server";
import { priceCheckoutLines } from "../../../../lib/payments/checkout-pricing";
import { parseCheckoutItems } from "../../../../lib/payments/checkout-request";
import { calculateVoucherPrice } from "../../../../lib/payments/voucher-pricing";
import {
  getVoucherByCode,
  getVoucherUsage,
  voucherIsAvailable,
} from "../../../../lib/payments/vouchers";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 8192) {
    return NextResponse.json({ error: "request_too_large" }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  if (!isRecord(body)) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  if (
    !/^[A-Z0-9][A-Z0-9-]{3,39}$/.test(code) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return NextResponse.json({ error: "voucher_invalid" }, { status: 400 });
  }
  if (body.studentToken !== undefined) {
    return NextResponse.json({ error: "voucher_student_discount_conflict" }, { status: 400 });
  }

  const parsedItems = parseCheckoutItems(body);
  if (!parsedItems.ok) {
    return NextResponse.json({ error: "invalid_products" }, { status: 400 });
  }

  const lines = await priceCheckoutLines(parsedItems.items, false);
  if (!lines) {
    return NextResponse.json({ error: "invalid_products" }, { status: 400 });
  }

  try {
    const voucher = await getVoucherByCode(code);
    if (!voucher || !voucherIsAvailable(voucher, email)) {
      return NextResponse.json({ error: "voucher_unavailable" }, { status: 400 });
    }

    const usage = await getVoucherUsage(voucher.id);
    if (usage.total >= voucher.maxUses) {
      return NextResponse.json({ error: "voucher_unavailable" }, { status: 409 });
    }

    const quote = calculateVoucherPrice(voucher, lines.map((line) => ({
      slug: line.slug,
      variantId: line.variantId,
      amountKz: line.amountKz,
    })));
    if (!quote.ok) {
      return NextResponse.json({ error: "voucher_not_applicable" }, { status: 400 });
    }

    return NextResponse.json(
      {
        code: voucher.code,
        kind: voucher.kind,
        originalAmountKz: quote.price.originalAmountKz,
        discountAmountKz: quote.price.discountAmountKz,
        amountKz: quote.price.amountKz,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[payments] voucher preview failed", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "voucher_validation_unavailable" }, { status: 503 });
  }
}
