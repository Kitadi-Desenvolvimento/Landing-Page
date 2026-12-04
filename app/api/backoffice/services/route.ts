import { NextResponse, type NextRequest } from "next/server";
import {
  errorResponse,
  readAdminJson,
  readAmountKz,
  readText,
} from "../../../lib/backoffice-request";
import { getAcceptedOrderSalesByService } from "../../../lib/payments/orders";
import type { ServiceRecord } from "../../../lib/service-types";
import { createSupabaseAdminClient } from "../../../lib/supabase/admin";
import { requireAdmin } from "../../../lib/supabase/require-admin";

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

export async function GET(request: NextRequest) {
  const authorization = await requireAdmin();
  if (!authorization.authorized) {
    return errorResponse(
      authorization.reason === "unauthenticated" ? "unauthorized" : "forbidden",
      authorization.reason === "unauthenticated" ? 401 : 403,
    );
  }

  const activeOnly = request.nextUrl.searchParams.get("active") === "true";
  let query = createSupabaseAdminClient()
    .from("services")
    .select("id,name,description,reference_amount_kz,active,created_at,updated_at")
    .order("name", { ascending: true });
  if (activeOnly) query = query.eq("active", true);

  const { data, error } = await query;
  if (error) {
    if (!isMissingServices(error)) {
      console.error("[backoffice] services list failed", error.code ?? "unknown");
    }
    return errorResponse(isMissingServices(error) ? "services_not_configured" : "services_unavailable", 503);
  }
  const services = (data ?? []) as ServiceRecord[];
  if (request.nextUrl.searchParams.get("stats") !== "true") {
    return NextResponse.json({ services }, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    const stats = await getAcceptedOrderSalesByService();
    return NextResponse.json({ services, stats }, { headers: { "Cache-Control": "no-store" } });
  } catch (statsError) {
    console.error("[backoffice] service sales failed", statsError instanceof Error ? statsError.message : "unknown");
    return NextResponse.json({ services, stats: null }, { headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request: NextRequest) {
  const parsed = await readAdminJson(request, 8_192);
  if (!parsed.ok) return parsed.response;

  const name = readText(parsed.body.name, 160);
  const description = readDescription(parsed.body.description);
  const referenceAmountKz = readReferenceAmount(parsed.body.referenceAmountKz);
  if (!name || description === undefined || referenceAmountKz === undefined) {
    return errorResponse("invalid_service", 400);
  }

  const { data, error } = await createSupabaseAdminClient()
    .from("services")
    .insert({
      name,
      description,
      reference_amount_kz: referenceAmountKz,
      created_by: parsed.user.id,
    })
    .select("id,name,description,reference_amount_kz,active,created_at,updated_at")
    .single();

  if (error) {
    if (isMissingServices(error)) return errorResponse("services_not_configured", 503);
    console.error("[backoffice] service creation failed", error.code ?? "unknown");
    return errorResponse("service_create_failed", 503);
  }
  return NextResponse.json(data as ServiceRecord, {
    status: 201,
    headers: { "Cache-Control": "no-store" },
  });
}
