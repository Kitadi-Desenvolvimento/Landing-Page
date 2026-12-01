import { NextResponse, type NextRequest } from "next/server";
import { errorResponse, readAdminJson } from "../../../../lib/backoffice-request";
import { createSupabaseAdminClient } from "../../../../lib/supabase/admin";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const parsed = await readAdminJson(request, 1024);
  if (!parsed.ok) return parsed.response;
  const { body } = parsed;

  if (typeof body.active !== "boolean") {
    return errorResponse("invalid_voucher_status", 400);
  }

  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return errorResponse("invalid_voucher_id", 400);
  }

  const { data, error } = await createSupabaseAdminClient()
    .from("vouchers")
    .update({ active: body.active })
    .eq("id", id)
    .select("id,active")
    .maybeSingle();

  if (error) {
    console.error("[backoffice] voucher status update failed", error.code);
    return errorResponse("voucher_update_failed", 503);
  }
  if (!data) return errorResponse("voucher_not_found", 404);
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
