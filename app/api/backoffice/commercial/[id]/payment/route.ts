import { NextResponse, type NextRequest } from "next/server";
import {
  errorResponse,
  readAdminJson,
  readAmountKz,
  readText,
  resolveEntryDate,
} from "../../../../../lib/backoffice-request";
import { getProductBySlugForDelivery } from "../../../../../lib/products";
import {
  manualPaymentMethods,
  newKitadiReference,
} from "../../../../../lib/payments/orders";
import { touchBackofficeData } from "../../../../../lib/read-cache";
import { createSupabaseAdminClient } from "../../../../../lib/supabase/admin";

type RouteContext = { params: Promise<{ id: string }> };

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const missingCrmCodes = new Set(["42P01", "PGRST202", "PGRST204", "PGRST205"]);

export async function POST(request: NextRequest, { params }: RouteContext) {
  const parsed = await readAdminJson(request, 8_192);
  if (!parsed.ok) return parsed.response;

  const { id } = await params;
  if (!uuidPattern.test(id)) return errorResponse("invalid_id", 400);

  const { body, user } = parsed;
  const itemType = body.itemType === undefined ? "product" : body.itemType;
  const productSlug = readText(body.productSlug, 100);
  const serviceId = typeof body.serviceId === "string" ? body.serviceId : null;
  const amountKz = readAmountKz(body.amountKz);
  const name = readText(body.name, 120);
  const rawEmail = body.email;
  const email = typeof rawEmail === "string" ? rawEmail.trim() || null : null;
  const emailProvided = email !== null ||
    (rawEmail !== undefined && rawEmail !== null && typeof rawEmail !== "string");
  const rawPhone = body.phone;
  const phone = typeof rawPhone === "string" ? rawPhone.trim().replace(/\s+/g, "") : "";
  const method = manualPaymentMethods.find((item) => item === body.method);
  const providerReference = typeof body.providerReference === "string" && body.providerReference.trim()
    ? readText(body.providerReference, 80)
    : null;
  const paidAt = resolveEntryDate(body.paidAt);
  const variantId = typeof body.variantId === "string" ? body.variantId : null;

  if (
    (itemType !== "product" && itemType !== "service") ||
    (itemType === "product" && (!productSlug || serviceId !== null || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(productSlug))) ||
    (itemType === "service" && (!serviceId || !uuidPattern.test(serviceId) || productSlug !== null)) ||
    !amountKz ||
    !name ||
    (emailProvided && (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) ||
    (rawPhone !== undefined && rawPhone !== null && typeof rawPhone !== "string") ||
    (phone && !/^\+?[0-9]{9,17}$/.test(phone)) ||
    !method ||
    (body.providerReference && !providerReference) ||
    !paidAt ||
    (body.variantId !== undefined && body.variantId !== null && variantId === null)
  ) {
    return errorResponse("invalid_crm_payment", 400);
  }

  try {
    let order: {
      courseSlug: string;
      productTitle: string;
      edition: string | null;
      variantId: string;
      variantLabel: string;
    };

    if (itemType === "product" && productSlug) {
      const product = await getProductBySlugForDelivery(productSlug);
      if (!product) return errorResponse("product_not_found", 404);

      const variants = product.data.course?.variants ?? [];
      const variant = variants.length
        ? variants.find((item) => item.id === variantId)
        : undefined;
      if (variants.length && !variant) return errorResponse("invalid_variant", 400);

      order = {
        courseSlug: product.slug,
        productTitle: product.data.title,
        edition: product.data.edition?.trim() || null,
        variantId: variant?.id ?? "default",
        variantLabel: variant?.label ?? "Compra",
      };
    } else if (itemType === "service" && serviceId) {
      const { data: service, error: serviceError } = await createSupabaseAdminClient()
        .from("services")
        .select("id,name,active")
        .eq("id", serviceId)
        .eq("active", true)
        .maybeSingle();
      if (serviceError) {
        if (missingCrmCodes.has(serviceError.code ?? "")) {
          return errorResponse("services_not_configured", 503);
        }
        console.error("[commercial] loading service failed", serviceError.code ?? "unknown");
        return errorResponse("services_unavailable", 503);
      }
      if (!service) return errorResponse("service_not_found", 404);
      order = {
        courseSlug: `service-${service.id.replace(/-/g, "")}`,
        productTitle: service.name,
        edition: null,
        variantId: "service",
        variantLabel: "Serviço",
      };
    } else {
      return errorResponse("invalid_crm_payment", 400);
    }

    const { data, error } = await createSupabaseAdminClient().rpc(
      "backoffice_register_crm_opportunity_payment",
      {
        p_opportunity_id: id,
        p_reference: newKitadiReference(),
        p_item_type: itemType,
        p_service_id: itemType === "service" ? serviceId : null,
        p_amount_kz: amountKz,
        p_course_slug: order.courseSlug,
        p_product_title: order.productTitle,
        p_edition: order.edition,
        p_variant_id: order.variantId,
        p_variant_label: order.variantLabel,
        p_customer_name: name,
        p_customer_email: email,
        p_customer_phone: phone,
        p_payment_method: method,
        p_provider_transaction_id: providerReference,
        p_paid_at: paidAt,
        p_actor_id: user.id,
        p_actor_email: user.email ?? "",
      },
    );

    if (error) {
      const message = error.message ?? "";
      if (missingCrmCodes.has(error.code ?? "")) {
        return errorResponse("commercial_not_configured", 503);
      }
      if (message.includes("period_closed")) return errorResponse("period_closed", 409);
      if (message.includes("opportunity_not_found")) return errorResponse("opportunity_not_found", 404);
      if (message.includes("opportunity_not_payable")) return errorResponse("opportunity_not_payable", 409);
      if (message.includes("service_not_found")) return errorResponse("service_not_found", 404);
      if (message.includes("crm_opportunity_payment_conflict")) {
        return errorResponse("payment_already_linked", 409);
      }
      if (message.includes("invalid_crm_payment")) return errorResponse("invalid_crm_payment", 400);

      console.error("[commercial] registering opportunity payment failed", error.code ?? "unknown");
      return errorResponse("crm_payment_failed", 503);
    }

    if (
      typeof data !== "object" ||
      data === null ||
      !("reference" in data) ||
      typeof data.reference !== "string" ||
      !("alreadyLinked" in data) ||
      typeof data.alreadyLinked !== "boolean"
    ) {
      console.error("[commercial] registering opportunity payment returned an invalid response");
      return errorResponse("crm_payment_failed", 503);
    }

    touchBackofficeData();
    return NextResponse.json(
      { reference: data.reference, alreadyLinked: data.alreadyLinked },
      { status: data.alreadyLinked ? 200 : 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error(
      "[commercial] registering opportunity payment failed",
      error instanceof Error ? error.message : "unknown",
    );
    return errorResponse("crm_payment_failed", 503);
  }
}
