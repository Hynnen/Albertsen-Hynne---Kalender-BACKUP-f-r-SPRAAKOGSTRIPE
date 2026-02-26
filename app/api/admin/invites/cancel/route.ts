// app/api/admin/invites/cancel/route.ts

import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await req.json().catch(() => ({}));
  const inviteId = String(id ?? "").trim();
  if (!inviteId) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  // Finn min familie + sjekk admin
  const { data: me, error: meErr } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (meErr) return NextResponse.json({ error: meErr.message }, { status: 400 });
  if (!me) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (me.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  // Slett kun hvis den er pending og tilhører samme familie
  const { error: delErr } = await supabase
    .from("family_invites")
    .delete()
    .eq("id", inviteId)
    .eq("family_id", me.family_id)
    .eq("status", "pending");

  if (delErr) return NextResponse.json({ error: delErr.message }, { status: 400 });

  return NextResponse.json({ ok: true });
}
