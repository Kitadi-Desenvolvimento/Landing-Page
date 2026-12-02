import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { offersPublicCheckout } from "../../../course-data";
import { errorResponse, readAdminJson, readText } from "../../../lib/backoffice-request";
import { getPublishedProductBySlug } from "../../../lib/products";
import { createSupabaseAdminClient } from "../../../lib/supabase/admin";
import { requireAdmin } from "../../../lib/supabase/require-admin";
import { minorUnitsToKz, parseKzMinorUnits } from "../../../lib/money";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function generatedCode() {
  return `KTD-${randomBytes(8).toString("hex").toUpperCase()}`;
}

export async function GET() {
  const authorization = await requireAdmin();
  if (!authorization.authorized) {
    return errorResponse(
      authorization.reason === "unauthenticated" ? "unauthorized" : "forbidden",
      authorization.reason === "unauthenticated" ? 401 : 403,
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: vouchers, error } = await admin
    .from("vouchers")
    .select("id,code,kind,discount_type,discount_value,product_slug,variant_id,recipient_email,max_uses,active,expires_at,created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) {
    console.error("[backoffice] voucher list failed", error.code);
    return errorResponse("voucher_list_failed", 503);
  }

  const ids = (vouchers ?? []).map((voucher) => voucher.id);
  let redemptions: { voucher_id: string; status: string }[] = [];
  if (ids.length > 0) {
    const result = await admin
      .from("voucher_redemptions")
      .select("voucher_id,status")
      .in("voucher_id", ids)
      .in("status", ["reserved", "redeemed"]);
    if (result.error) {
      console.error("[backoffice] voucher usage list failed", result.error.code);
      return errorResponse("voucher_usage_failed", 503);
    }
    redemptions = result.data ?? [];
  }

  const usageByVoucher = new Map<string, { reserved: number; redeemed: number }>();
  for (const redemption of redemptions) {
    const usage = usageByVoucher.get(redemption.voucher_id) ?? { reserved: 0, redeemed: 0 };
    if (redemption.status === "redeemed") usage.redeemed += 1;
    if (redemption.status === "reserved") usage.reserved += 1;
    usageByVoucher.set(redemption.voucher_id, usage);
  }

  return NextResponse.json(
    {
      vouchers: (vouchers ?? []).map((voucher) => ({
        ...voucher,
        usage: usageByVoucher.get(voucher.id) ?? { reserved: 0, redeemed: 0 },
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const parsed = await readAdminJson(request, 4096);
  if (!parsed.ok) return parsed.response;
  const { body, user } = parsed;

  if (!isRecord(body) || (body.kind !== "gift" && body.kind !== "discount")) {
    return errorResponse("invalid_voucher", 400);
  }

  const customCode = body.code === undefined || body.code === ""
    ? null
    : readText(body.code, 40)?.toUpperCase() ?? null;
  if (
    (body.code !== undefined && body.code !== "" && !customCode) ||
    (customCode !== null && !/^[A-Z0-9][A-Z0-9-]{3,39}$/.test(customCode))
  ) {
    return errorResponse("invalid_voucher_code", 400);
  }

  const productSlug = body.productSlug === undefined || body.productSlug === ""
    ? null
    : readText(body.productSlug, 100);
  const variantId = body.variantId === undefined || body.variantId === ""
    ? null
    : readText(body.variantId, 40);
  const recipientEmail = body.recipientEmail === undefined || body.recipientEmail === ""
    ? null
    : readText(body.recipientEmail, 254)?.toLowerCase() ?? null;
  const maxUses = body.maxUses === undefined
    ? 1
    : typeof body.maxUses === "number" && Number.isSafeInteger(body.maxUses)
      ? body.maxUses
      : Number.NaN;
  const expiresAtInput = body.expiresAt === undefined || body.expiresAt === ""
    ? null
    : readText(body.expiresAt, 10);
  const expiresAt = expiresAtInput && isDateOnly(expiresAtInput)
    ? new Date(`${expiresAtInput}T23:59:59+01:00`).toISOString()
    : null;

  if (
    (body.productSlug !== undefined && body.productSlug !== "" && !productSlug) ||
    (body.variantId !== undefined && body.variantId !== "" && !variantId) ||
    (body.recipientEmail !== undefined && body.recipientEmail !== "" &&
      (!recipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail))) ||
    !Number.isSafeInteger(maxUses) || maxUses < 1 || maxUses > 100_000 ||
    (body.expiresAt !== undefined && body.expiresAt !== "" && (!expiresAtInput || !expiresAt))
  ) {
    return errorResponse("invalid_voucher", 400);
  }

  if (body.kind === "gift" && !productSlug) {
    return errorResponse("gift_product_required", 400);
  }

  if (variantId && !productSlug) {
    return errorResponse("variant_requires_product", 400);
  }

  if (productSlug) {
    const product = await getPublishedProductBySlug(productSlug);
    if (!product || !offersPublicCheckout(product.data)) {
      return errorResponse("voucher_product_unavailable", 400);
    }
    const variants = product.data.course?.variants ?? [];
    if (
      variantId &&
      (variants.length === 0 || !variants.some((variant) => variant.id === variantId))
    ) {
      return errorResponse("invalid_variant", 400);
    }
  }

  let discountType: "percent" | "fixed" | null = null;
  let discountValue: number | null = null;
  if (body.kind === "discount") {
    discountType = body.discountType === "percent" || body.discountType === "fixed"
      ? body.discountType
      : null;
    if (discountType === "percent") {
      discountValue = typeof body.discountValue === "number" &&
        Number.isSafeInteger(body.discountValue)
        ? body.discountValue
        : null;
    } else if (discountType === "fixed") {
      const minorUnits = parseKzMinorUnits(body.discountValue);
      discountValue = minorUnits === null ? null : minorUnitsToKz(minorUnits);
    }
    if (
      !discountType ||
      !discountValue ||
      discountValue <= 0 ||
      (discountType === "percent" && discountValue >= 100) ||
      (discountType === "fixed" && discountValue > 1_000_000_000)
    ) {
      return errorResponse("invalid_discount", 400);
    }
  }

  const admin = createSupabaseAdminClient();
  let created: Record<string, unknown> | null = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const code = customCode ?? generatedCode();
    const { data, error } = await admin
      .from("vouchers")
      .insert({
        code,
        kind: body.kind,
        discount_type: discountType,
        discount_value: discountValue,
        product_slug: productSlug,
        variant_id: variantId,
        recipient_email: recipientEmail,
        max_uses: maxUses,
        active: true,
        expires_at: expiresAt,
        created_by: user.id,
      })
      .select("id,code,kind,discount_type,discount_value,product_slug,variant_id,recipient_email,max_uses,active,expires_at,created_at")
      .maybeSingle();

    if (!error && data) {
      created = data;
      break;
    }
    if (customCode || error?.code !== "23505") {
      console.error("[backoffice] voucher creation failed", error?.code ?? "unknown");
      return errorResponse(error?.code === "23505" ? "voucher_code_in_use" : "voucher_create_failed", error?.code === "23505" ? 409 : 503);
    }
  }

  if (!created) return errorResponse("voucher_code_generation_failed", 503);
  return NextResponse.json({ ...created, usage: { reserved: 0, redeemed: 0 } }, { status: 201 });
}
