// app/api/family/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const supabase = await createSupabaseServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: me, error: meErr } = await supabase
    .from("family_members")
    .select("family_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (meErr) return NextResponse.json({ error: meErr.message }, { status: 400 });
  if (!me) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  // Bruk admin-klient for families-oppslag: vanlige medlemmer kan ha begrenset RLS-tilgang til families-tabellen
  const admin = createSupabaseAdminClient();
  const { data: fam, error: fErr } = await admin
    .from("families")
    .select("id, name")
    .eq("id", me.family_id)
    .single();

  if (fErr) return NextResponse.json({ error: fErr.message }, { status: 400 });

  return NextResponse.json({ family: fam });
}
