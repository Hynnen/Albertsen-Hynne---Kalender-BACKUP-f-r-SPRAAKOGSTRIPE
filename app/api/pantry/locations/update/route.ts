// app/api/pantry/locations/update/route.ts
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

  // Verify ownership
  const { data: loc } = await admin
    .from("pantry_locations")
    .select("id")
    .eq("id", id)
    .eq("family_id", membership.family_id)
    .maybeSingle();
  if (!loc) return NextResponse.json({ error: "Ikke funnet" }, { status: 404 });

  const patch: Record<string, unknown> = {};
  if (typeof body?.name === "string" && body.name.trim()) {
    patch.name = body.name.trim();
  }

  if (typeof body?.check_on_shopping === "boolean") {
    patch.check_on_shopping = body.check_on_shopping;
  }

  // Setting as default: remove default from others first
  if (body?.is_default === true) {
    await admin
      .from("pantry_locations")
      .update({ is_default: false })
      .eq("family_id", membership.family_id);
    patch.is_default = true;
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ ok: true });
  }

  const { error } = await admin
    .from("pantry_locations")
    .update(patch)
    .eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
