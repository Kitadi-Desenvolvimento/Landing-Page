import { NextResponse } from "next/server";
import {
  CartLedgerNotReadyError,
  newKitadiReference,
  type KitadiOrder,
  saveOrder,
  updateOrder,
  type CartItem,
} from "../../../lib/payments/orders";
import { priceCheckoutLines } from "../../../lib/payments/checkout-pricing";
import { parseCheckoutItems } from "../../../lib/payments/checkout-request";
import { calculateVoucherPrice } from "../../../lib/payments/voucher-pricing";
import {
  getVoucherByCode,
  getVoucherUsage,
  releaseVoucherRedemption,
  reserveVoucherRedemption,
  VoucherUnavailableError,
  voucherIsAvailable,
} from "../../../lib/payments/vouchers";
import { getVerifiedStudent } from "../../../lib/students-server";
import { sendKitadiPaymentEmail } from "../../../lib/payments/kitadi-email";
import {
  createWipayHostedPayment,
  ensureWipaySignatureToken,
  isWipayConfigured,
  WipayError,
} from "../../../lib/payments/wipay";
import { parseKzMinorUnits, subtractKzAmounts, sumKzAmounts } from "../../../lib/money";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readString(value: unknown, maxLength: number) {
  return typeof value === "string" && value.trim().length <= maxLength
    ? value.trim()
    : null;
}

function siteOrigin(request: Request) {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const hostname = forwardedHost || new URL(request.url).hostname;
  const protocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
  if (hostname === "localhost" || hostname.endsWith("kitadi.co.ao")) {
    const localProtocol = hostname === "localhost" ? "http" : protocol;
    return `${localProtocol}://${hostname}`;
  }
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  return configured ? configured.replace(/\/$/, "") : new URL(request.url).origin;
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 16_384) {
    return NextResponse.json(
      { error: "O pedido excede o tamanho permitido." },
      { status: 413 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "O corpo do pedido não contém JSON válido." },
      { status: 400 },
    );
  }

  if (!isRecord(body)) {
    return NextResponse.json(
      { error: "Os dados da inscrição são inválidos." },
      { status: 400 },
    );
  }

  const parsedItems = parseCheckoutItems(body);
  if (!parsedItems.ok) {
    return NextResponse.json({ error: parsedItems.error }, { status: 400 });
  }
  const requests = parsedItems.items;

  const name = readString(body.name, 120);
  const email = readString(body.email, 254);
  const phone = readString(body.phone, 24);
  const companyName = typeof body.companyName === "string"
    ? body.companyName.trim()
    : "";
  const analyticsSessionId =
    typeof body.analyticsSessionId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.analyticsSessionId)
      ? body.analyticsSessionId
      : null;
  let applyStudentDiscount = false;
  const voucherCode = body.voucherCode === undefined
    ? null
    : readString(body.voucherCode, 40)?.toUpperCase() ?? null;
  if (body.voucherCode !== undefined && !voucherCode) {
    return NextResponse.json({ error: "O código do voucher é inválido." }, { status: 400 });
  }

  if (body.studentToken !== undefined) {
    if (typeof body.studentToken !== "string") {
      return NextResponse.json({ error: "Verificação de aluno inválida." }, { status: 400 });
    }
    try {
      const studentVerified = await getVerifiedStudent(body.studentToken);
      if (!studentVerified) return NextResponse.json({ error: "A verificação de aluno expirou. Confirme novamente." }, { status: 401 });
      applyStudentDiscount = true;
    } catch (error) {
      console.error("[payments] student verification failed", error instanceof Error ? error.message : "unknown");
      return NextResponse.json({ error: "Não foi possível verificar o desconto de aluno." }, { status: 503 });
    }
  }

  if (voucherCode && applyStudentDiscount) {
    return NextResponse.json(
      { error: "O voucher não pode ser acumulado com o desconto de aluno. Remova um dos descontos." },
      { status: 400 },
    );
  }

  const pricedLines = await priceCheckoutLines(requests, applyStudentDiscount);
  if (!pricedLines) {
    return NextResponse.json(
      { error: "Verifique os produtos e os dados de contacto antes de continuar." },
      { status: 400 },
    );
  }

  const originalAmountKz = sumKzAmounts(pricedLines.map((line) => line.originalAmountKz));
  let lines = pricedLines;
  let voucherId: string | null = null;
  let voucherDiscountAmountKz = 0;
  if (voucherCode) {
    try {
      const voucher = await getVoucherByCode(voucherCode);
      if (!voucher || !email || !voucherIsAvailable(voucher, email)) {
        return NextResponse.json({ error: "O voucher é inválido, expirou ou não se aplica a este email." }, { status: 400 });
      }
      const usage = await getVoucherUsage(voucher.id);
      if (usage.total >= voucher.maxUses) {
        return NextResponse.json({ error: "Este voucher já atingiu o limite de utilizações." }, { status: 409 });
      }
      const quote = calculateVoucherPrice(voucher, pricedLines.map((line) => ({
        slug: line.slug,
        variantId: line.variantId,
        amountKz: line.amountKz,
      })));
      if (!quote.ok) {
        return NextResponse.json({ error: "Este voucher não se aplica aos produtos seleccionados." }, { status: 400 });
      }
      voucherId = voucher.id;
      voucherDiscountAmountKz = quote.price.discountAmountKz;
      lines = pricedLines.map((line, index) => ({
        ...line,
        amountKz: quote.price.lines[index]?.amountKz ?? line.amountKz,
      }));
    } catch (error) {
      console.error("[payments] voucher validation failed", error instanceof Error ? error.message : "unknown");
      return NextResponse.json({ error: "Não foi possível validar o voucher. Tente novamente." }, { status: 503 });
    }
  }

  const amountKz = sumKzAmounts(lines.map((line) => line.amountKz));
  const discountPercent = applyStudentDiscount && lines.every((line) => line.discountPercent === lines[0]?.discountPercent)
    ? lines[0]?.discountPercent ?? null
    : null;
  const first = lines[0];
  const cartItems: CartItem[] | undefined = lines.length > 1
    ? lines.map((line) => ({
      slug: line.slug,
      title: line.title,
      variantId: line.variantId,
      variantLabel: line.variantLabel,
      amountKz: line.amountKz,
      originalAmountKz: line.originalAmountKz,
      discountAmountKz: subtractKzAmounts(line.originalAmountKz, line.amountKz),
    }))
    : undefined;
  const editions = [...new Set(lines.map((line) => line.edition))];

  if (
    !first ||
    parseKzMinorUnits(amountKz) === null ||
    !name ||
    !email ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !phone ||
    !/^\+?[0-9 ]{9,17}$/.test(phone) ||
    companyName.length > 160 ||
    (body.companyName !== undefined && typeof body.companyName !== "string")
  ) {
    return NextResponse.json(
      { error: "Verifique o curso e os dados de contacto antes de continuar." },
      { status: 400 },
    );
  }

  if (amountKz > 0 && !isWipayConfigured()) {
    console.error("WiPay credentials are not configured.");
    return NextResponse.json(
      { error: "O serviço de pagamentos ainda não está configurado." },
      { status: 503 },
    );
  }

  if (amountKz > 0) {
    try {
      await ensureWipaySignatureToken();
    } catch (error) {
      const code = error instanceof WipayError ? error.code : "signature_token_cache_unavailable";
      console.error("[payments] could not prepare WiPay callback verification", { code });
      return NextResponse.json(
        { error: "Não foi possível preparar a confirmação segura do pagamento." },
        { status: 503 },
      );
    }
  }

  const reference = newKitadiReference();
  const now = new Date().toISOString();
  if (voucherCode) {
    try {
      await reserveVoucherRedemption({
        code: voucherCode,
        reference,
        email: email ?? "",
        discountAmountKz: voucherDiscountAmountKz,
        subtotalKz: sumKzAmounts(pricedLines.map((line) => line.amountKz)),
      });
    } catch (error) {
      if (error instanceof VoucherUnavailableError) {
        return NextResponse.json({ error: "Este voucher já não está disponível." }, { status: 409 });
      }
      console.error("[payments] voucher reservation failed", error instanceof Error ? error.message : "unknown");
      return NextResponse.json({ error: "Não foi possível reservar o voucher. Tente novamente." }, { status: 503 });
    }
  }

  let savedOrder: KitadiOrder;
  try {
    savedOrder = await saveOrder({
      reference,
      amountKz,
      originalAmountKz: applyStudentDiscount || voucherCode ? originalAmountKz : null,
      studentDiscountPercent: discountPercent,
      discountAmountKz: applyStudentDiscount
        ? subtractKzAmounts(originalAmountKz, amountKz)
        : voucherDiscountAmountKz,
      voucherId,
      voucherCode,
      courseSlug: first.slug,
      productTitle: lines.length === 1
        ? first.title
        : lines.map((line) => line.title).join(" + ").slice(0, 180),
      variantId: lines.length === 1 ? first.variantId : "carrinho",
      variantLabel: lines.length === 1 ? first.variantLabel : `${lines.length} itens`,
      edition: editions.length === 1 ? editions[0] : null,
      cartItems,
      name,
      email,
      phone: phone.replace(/\s+/g, ""),
      customerCompany: companyName || null,
      status: amountKz === 0 ? "accepted" : "pending",
      paymentProvider: amountKz === 0 ? "voucher" : "wipay",
      paymentMethod: null,
      providerStatus: null,
      providerTransactionId: null,
      reason: null,
      createdAt: now,
      updatedAt: now,
      paidAt: amountKz === 0 ? now : null,
      checkedIn: false,
      checkedInAt: null,
      checkedInBy: null,
      analyticsSessionId,
    });
  } catch (error) {
    if (voucherCode) {
      try {
        await releaseVoucherRedemption(reference);
      } catch (releaseError) {
        console.error("[payments] could not release voucher after order creation failure", {
          reference,
          reason: releaseError instanceof Error ? releaseError.message : "unknown",
        });
      }
    }
    if (error instanceof CartLedgerNotReadyError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error(
      "[payments] could not persist order before checkout",
      error instanceof Error ? error.message : "unknown",
    );
    return NextResponse.json(
      { error: "Não foi possível registar o pagamento. Tente novamente." },
      { status: 503 },
    );
  }

  if (amountKz === 0) {
    if (!savedOrder.emailSentAt) {
      const emailResult = await sendKitadiPaymentEmail(savedOrder);
      if (emailResult.ok) {
      try {
        await updateOrder(reference, {
          emailSentAt: new Date().toISOString(),
          emailProviderMessageId: emailResult.messageId || null,
        });
      } catch (error) {
        console.error("[payments] could not persist voucher confirmation email delivery", {
          reference,
          reason: error instanceof Error ? error.message : "unknown",
        });
      }
      }
    }
    return NextResponse.json(
      {
        reference,
        amount: 0,
        originalAmount: originalAmountKz,
        discountAmount: voucherDiscountAmountKz,
        currency: "AOA",
        status: "accepted",
      },
      { status: 201 },
    );
  }

  const origin = siteOrigin(request);
  let checkoutUrl: string;
  try {
    const payment = await createWipayHostedPayment({
      amountKz,
      customer: phone.replace(/\s+/g, ""),
      reference,
      successUrl: `${origin}/checkout/retorno?status=success&reference=${reference}`,
      failureUrl: `${origin}/checkout/retorno?status=error&reference=${reference}`,
    });
    checkoutUrl = payment.checkoutUrl;
  } catch (error) {
    const code = error instanceof WipayError ? error.code : "unknown";
    console.error("WiPay hosted payment failed.", code);
    await updateOrder(reference, {
      status: "rejected",
      providerStatus: code,
      reason: code,
    });
    const status = code === "config_missing" ? 503 : 502;
    return NextResponse.json(
      {
        error:
          code === "config_missing"
            ? "O serviço de pagamentos ainda não está configurado."
            : "Não foi possível criar a cobrança. Tente novamente.",
      },
      { status },
    );
  }

  return NextResponse.json(
    {
      customId: reference,
      chargeId: reference,
      status: "pending",
      checkoutUrl,
      entity: null,
      reference,
      amount: amountKz,
      originalAmount: originalAmountKz,
      discountAmount: voucherDiscountAmountKz || (applyStudentDiscount ? subtractKzAmounts(originalAmountKz, amountKz) : 0),
      currency: "AOA",
      expiresAt: null,
    },
    { status: 201 },
  );
}
