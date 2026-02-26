// app/api/admin/members/set-propose/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: me } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!me) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (me.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const userId = (body?.userId ?? "").toString().trim();
  const canPropose = body?.canPropose === true;

  if (!userId) return NextResponse.json({ error: "Mangler userId" }, { status: 400 });

  const admin = createSupabaseAdminClient();

  // Verifiser at brukeren er i samme familie
  const { data: member } = await admin
    .from("family_members")
    .select("user_id, role")
    .eq("family_id", me.family_id)
    .eq("user_id", userId)
    .maybeSingle();

  if (!member) return NextResponse.json({ error: "Bruker ikke i familien" }, { status: 404 });

  const { error } = await admin
    .from("family_members")
    .update({ can_propose_chores: canPropose })
    .eq("family_id", me.family_id)
    .eq("user_id", userId);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
