import { NextResponse, type NextRequest } from "next/server";
import {
  errorResponse,
  readAdminJson,
  readAmountKz,
  readText,
  resolveEntryDate,
} from "../../../lib/backoffice-request";
import { getProductBySlugForDelivery } from "../../../lib/products";
import {
  createManualOrder,
  manualPaymentMethods,
  PaymentLedgerNotMigratedError,
  PeriodClosedError,
} from "../../../lib/payments/orders";
import { createSupabaseAdminClient } from "../../../lib/supabase/admin";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  const parsed = await readAdminJson(request, 4096);
  if (!parsed.ok) return parsed.response;
  const { body, user } = parsed;

  const itemType = body.itemType === undefined ? "product" : body.itemType;
  const courseSlug = readText(body.courseSlug, 100);
  const serviceId = typeof body.serviceId === "string" ? body.serviceId : null;
  const variantId = typeof body.variantId === "string" ? body.variantId : null;
  const amountKz = readAmountKz(body.amountKz);
  const name = readText(body.name, 120);
  const rawEmail = body.email;
  const email = typeof rawEmail === "string" ? rawEmail.trim() : "";
  const emailProvided = email.length > 0 ||
    (rawEmail !== undefined && rawEmail !== null && typeof rawEmail !== "string");
  const rawPhone = body.phone;
  const phone = typeof rawPhone === "string" ? rawPhone.trim().replace(/\s+/g, "") : "";
  const method = manualPaymentMethods.find((item) => item === body.method);
  const providerReference = typeof body.providerReference === "string" && body.providerReference.trim()
    ? readText(body.providerReference, 80)
    : null;
  const paidAt = resolveEntryDate(body.paidAt);

  if (
    (itemType !== "product" && itemType !== "service") ||
    (itemType === "product" && (!courseSlug || serviceId !== null)) ||
    (itemType === "service" && (!serviceId || courseSlug !== null || !uuidPattern.test(serviceId))) ||
    !amountKz ||
    !name ||
    (emailProvided && (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) ||
    (rawPhone !== undefined && rawPhone !== null && typeof rawPhone !== "string") ||
    (phone && !/^\+?[0-9]{9,17}$/.test(phone)) ||
    !method ||
    (body.providerReference && !providerReference) ||
    !paidAt
  ) {
    return errorResponse("invalid_payment", 400);
  }

  try {
    let orderProduct: { slug: string; title: string; edition: string | null };
    let orderVariant: { id: string; label: string };

    if (itemType === "product" && courseSlug) {
      const product = await getProductBySlugForDelivery(courseSlug);
      if (!product) return errorResponse("product_not_found", 404);

      const variants = product.data.course?.variants ?? [];
      const variant = variants.length
        ? variants.find((item) => item.id === variantId)
        : undefined;
      if (variants.length && !variant) return errorResponse("invalid_variant", 400);

      orderProduct = {
        slug: product.slug,
        title: product.data.title,
        edition: product.data.edition?.trim() || null,
      };
      orderVariant = variant
        ? { id: variant.id, label: variant.label }
        : { id: "default", label: "Compra" };
    } else if (itemType === "service" && serviceId) {
      const { data: service, error: serviceError } = await createSupabaseAdminClient()
        .from("services")
        .select("id,name,active")
        .eq("id", serviceId)
        .eq("active", true)
        .maybeSingle();
      if (serviceError) {
        console.error("[backoffice] loading payment service failed", serviceError.code ?? "unknown");
        return errorResponse(
          serviceError.code === "42P01" || serviceError.code === "PGRST205"
            ? "services_not_configured"
            : "services_unavailable",
          503,
        );
      }
      if (!service) return errorResponse("service_not_found", 404);

      orderProduct = {
        slug: `service-${service.id.replace(/-/g, "")}`,
        title: service.name,
        edition: null,
      };
      orderVariant = { id: "service", label: "Serviço" };
    } else {
      return errorResponse("invalid_payment", 400);
    }

    const order = await createManualOrder({
      itemType,
      serviceId,
      product: orderProduct,
      variant: orderVariant,
      amountKz,
      name,
      email,
      phone,
      method,
      providerReference,
      paidAt,
      createdBy: user.id,
    });

    return NextResponse.json(
      { reference: order.reference },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof PaymentLedgerNotMigratedError) {
      return errorResponse("ledger_not_migrated", 503);
    }
    if (error instanceof PeriodClosedError) return errorResponse("period_closed", 409);
    console.error("[backoffice] manual payment failed", error instanceof Error ? error.message : "unknown");
    return errorResponse("manual_payment_failed", 503);
  }
}
