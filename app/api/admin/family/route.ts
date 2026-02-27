// app/api/admin/family/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const supabase = await createSupabaseServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: me, error: meErr } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (meErr) return NextResponse.json({ error: meErr.message }, { status: 400 });
  if (!me) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (me.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  // Bruk admin-klient for å hente familiedata — omgår RLS på families-tabellen
  // (bruker er allerede verifisert som admin via family_members over)
  const adminClient = createSupabaseAdminClient();
  const { data: family, error: fErr } = await adminClient
    .from("families")
    .select("id, name")
    .eq("id", me.family_id)
    .maybeSingle();

  if (fErr) return NextResponse.json({ error: fErr.message }, { status: 400 });
  if (!family) return NextResponse.json({ error: "Family not found" }, { status: 404 });

  return NextResponse.json({ family });
}
