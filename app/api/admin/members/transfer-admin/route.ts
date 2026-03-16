// app/api/admin/members/transfer-admin/route.ts
// Admin gir adminrollen til et annet familiemedlem.
// Brukes når admin forlater familien og trengs en ny admin.
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const newAdminUserId = String(body?.newAdminUserId ?? "").trim();
  if (!newAdminUserId) return NextResponse.json({ error: "Mangler newAdminUserId" }, { status: 400 });
  if (newAdminUserId === user.id) return NextResponse.json({ error: "Du er allerede admin" }, { status: 400 });

  const { data: me } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!me) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (me.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  // Sjekk at newAdminUserId er i samme familie
  const { data: target } = await supabase
    .from("family_members")
    .select("user_id, role")
    .eq("family_id", me.family_id)
    .eq("user_id", newAdminUserId)
    .maybeSingle();

  if (!target) return NextResponse.json({ error: "Bruker ikke funnet i familien" }, { status: 404 });

  const adminClient = createSupabaseAdminClient();

  // Gi ny admin admin-rollen
  await adminClient
    .from("family_members")
    .update({ role: "admin" })
    .eq("family_id", me.family_id)
    .eq("user_id", newAdminUserId);

  // Oppdater admin_user_id på abonnementet
  await adminClient
    .from("family_subscriptions")
    .update({ admin_user_id: newAdminUserId })
    .eq("family_id", me.family_id);

  return NextResponse.json({ ok: true });
}
