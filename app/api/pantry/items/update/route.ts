// app/api/pantry/items/update/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: membership } = await supabase
    .from("family_members")
    .select("family_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const id = (body?.id ?? "").toString().trim();
  if (!id) return NextResponse.json({ error: "Mangler id" }, { status: 400 });

  const admin = createSupabaseAdminClient();

  // Verify item belongs to this family
  const { data: existing } = await admin
    .from("pantry_items")
    .select("id")
    .eq("id", id)
    .eq("family_id", membership.family_id)
    .maybeSingle();
  if (!existing) return NextResponse.json({ error: "Ikke funnet" }, { status: 404 });

  const patch: Record<string, unknown> = {};
  if (typeof body?.name === "string" && body.name.trim()) patch.name = body.name.trim();
  if ("quantity" in body) patch.quantity = body.quantity?.toString().trim() || null;
  if ("expiry_date" in body) patch.expiry_date = body.expiry_date || null;
  if ("notes" in body) patch.notes = body.notes?.toString().trim() || null;
  if ("category_id" in body) patch.category_id = body.category_id || null;
  if ("location_id" in body) patch.location_id = body.location_id || null;

  if (Object.keys(patch).length === 0) return NextResponse.json({ ok: true });

  const { error } = await admin
    .from("pantry_items")
    .update(patch)
    .eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
