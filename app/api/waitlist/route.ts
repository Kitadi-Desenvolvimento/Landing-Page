import { NextResponse, type NextRequest } from "next/server";
import { parseWaitlistInput } from "../../lib/waitlist-input";
import { createSupabaseAdminClient } from "../../lib/supabase/admin";

function failure(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return failure("invalid_origin", 403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return failure("invalid_content_type", 415);
  if (Number(request.headers.get("content-length") ?? 0) > 4096) return failure("request_too_large", 413);
  let payload: unknown;
  try {
    const body = await request.text();
    if (body.length > 4096) return failure("request_too_large", 413);
    payload = JSON.parse(body);
  } catch {
    return failure("invalid_json", 400);
  }
  const input = parseWaitlistInput(payload);
  if (!input) return failure("invalid_waitlist", 400);
  const admin = createSupabaseAdminClient();
  const { data: product, error: productError } = await admin.from("products")
    .select("data,published").eq("slug", input.productSlug).maybeSingle();
  if (productError) {
    console.error("[waitlist] product lookup failed", productError.code);
    return failure("waitlist_unavailable", 503);
  }
  if (!product?.published || product.data?.waitlistEnabled !== true) return failure("waitlist_closed", 404);
  const { error } = await admin.from("product_waitlist").insert({
    product_slug: input.productSlug,
    name: input.name,
    phone: input.phone,
    email: input.email,
  });
  if (error?.code === "23505") return failure("waitlist_duplicate", 409);
  if (error) {
    console.error("[waitlist] insert failed", error.code);
    return failure("waitlist_unavailable", 503);
  }
  return NextResponse.json({ ok: true }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
