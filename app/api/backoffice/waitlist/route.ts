import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "../../../lib/supabase/admin";
import { requireAdmin } from "../../../lib/supabase/require-admin";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.reason === "unauthenticated" ? "unauthorized" : "forbidden" },
      { status: auth.reason === "unauthenticated" ? 401 : 403 });
  }
  const slug = request.nextUrl.searchParams.get("product") ?? "";
  const pageText = request.nextUrl.searchParams.get("page") ?? "0";
  if ((slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) || !/^\d{1,5}$/.test(pageText)) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const page = Number(pageText);
  let query = createSupabaseAdminClient().from("product_waitlist")
    .select("id,product_slug,name,phone,email,created_at", { count: "exact" })
    .order("created_at", { ascending: false }).order("id", { ascending: false })
    .range(page * 50, page * 50 + 49);
  if (slug) query = query.eq("product_slug", slug);
  const { data, error, count } = await query;
  if (error) {
    console.error("[backoffice] waitlist lookup failed", error.code);
    return NextResponse.json({ error: "waitlist_unavailable" }, { status: 503 });
  }
  return NextResponse.json({ entries: data, count }, { headers: { "Cache-Control": "no-store" } });
}
