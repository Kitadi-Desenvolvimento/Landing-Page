import { NextResponse, type NextRequest } from "next/server";
import {
  errorResponse,
  readAdminJson,
  readAmountKz,
  readText,
} from "../../../../lib/backoffice-request";
import type { ServiceRecord } from "../../../../lib/service-types";
import { createSupabaseAdminClient } from "../../../../lib/supabase/admin";
import { requireAdmin } from "../../../../lib/supabase/require-admin";

type RouteContext = { params: Promise<{ id: string }> };

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function readDescription(value: unknown): string | undefined {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string" || value.trim().length > 1000) return undefined;
  return value.trim();
}

function readReferenceAmount(value: unknown): number | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  return readAmountKz(value) ?? undefined;
}

function isMissingServices(error: { code?: string }) {
  return error.code === "42P01" || error.code === "PGRST205";
}

async function authorize(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return errorResponse("invalid_origin", 403);
  }
  const authorization = await requireAdmin();
  if (!authorization.authorized) {
    return errorResponse(
      authorization.reason === "unauthenticated" ? "unauthorized" : "forbidden",
      authorization.reason === "unauthenticated" ? 401 : 403,
    );
  }
  return null;
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const parsed = await readAdminJson(request, 8_192);
  if (!parsed.ok) return parsed.response;
  const { id } = await params;
  if (!uuidPattern.test(id)) return errorResponse("invalid_id", 400);

  const name = readText(parsed.body.name, 160);
  const description = readDescription(parsed.body.description);
  const referenceAmountKz = readReferenceAmount(parsed.body.referenceAmountKz);
  const active = parsed.body.active;
  if (
    !name ||
    description === undefined ||
    referenceAmountKz === undefined ||
    typeof active !== "boolean"
  ) {
    return errorResponse("invalid_service", 400);
  }

  const { data, error } = await createSupabaseAdminClient()
    .from("services")
    .update({
      name,
      description,
      reference_amount_kz: referenceAmountKz,
      active,
    })
    .eq("id", id)
    .select("id,name,description,reference_amount_kz,active,created_at,updated_at")
    .maybeSingle();

  if (error) {
    if (isMissingServices(error)) return errorResponse("services_not_configured", 503);
    console.error("[backoffice] service update failed", error.code ?? "unknown");
    return errorResponse("service_update_failed", 503);
  }
  if (!data) return errorResponse("service_not_found", 404);
  return NextResponse.json(data as ServiceRecord, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  const denied = await authorize(request);
  if (denied) return denied;
  const { id } = await params;
  if (!uuidPattern.test(id)) return errorResponse("invalid_id", 400);

  const admin = createSupabaseAdminClient();
  const [paymentUsage, opportunityUsage] = await Promise.all([
    admin.from("payment_orders").select("reference").eq("service_id", id).limit(1),
    admin.from("crm_opportunities").select("id").eq("service_id", id).limit(1),
  ]);
  const usageError = paymentUsage.error ?? opportunityUsage.error;
  if (usageError) {
    if (isMissingServices(usageError)) return errorResponse("services_not_configured", 503);
    console.error("[backoffice] checking service usage failed", usageError.code ?? "unknown");
    return errorResponse("service_delete_failed", 503);
  }

  const isUsed = Boolean(paymentUsage.data?.length || opportunityUsage.data?.length);
  if (isUsed) {
    const { data, error } = await admin
      .from("services")
      .update({ active: false })
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error) {
      if (isMissingServices(error)) return errorResponse("services_not_configured", 503);
      console.error("[backoffice] service archive failed", error.code ?? "unknown");
      return errorResponse("service_delete_failed", 503);
    }
    if (!data) return errorResponse("service_not_found", 404);
    return NextResponse.json({ archived: true }, { headers: { "Cache-Control": "no-store" } });
  }

  const { data, error } = await admin
    .from("services")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) {
    if (isMissingServices(error)) return errorResponse("services_not_configured", 503);
    if (error.code === "23503") {
      const { error: archiveError } = await admin
        .from("services")
        .update({ active: false })
        .eq("id", id);
      if (archiveError) {
        console.error("[backoffice] service archive after concurrent use failed", archiveError.code ?? "unknown");
        return errorResponse("service_delete_failed", 503);
      }
      return NextResponse.json({ archived: true }, { headers: { "Cache-Control": "no-store" } });
    }
    console.error("[backoffice] service deletion failed", error.code ?? "unknown");
    return errorResponse("service_delete_failed", 503);
  }
  if (!data) return errorResponse("service_not_found", 404);
  return NextResponse.json({ deleted: true }, { headers: { "Cache-Control": "no-store" } });
}
