// app/api/admin/reset-child-password/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Finn familiemedlemskap + rolle
  const { data: membership } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (membership.role !== "admin")
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const userId = (body?.userId ?? "").toString().trim();
  const newPassword = (body?.newPassword ?? "").toString();

  if (!userId) return NextResponse.json({ error: "Mangler userId" }, { status: 400 });
  if (newPassword.length < 6)
    return NextResponse.json({ error: "Passord m\u00e5 v\u00e6re minst 6 tegn" }, { status: 400 });

  const admin = createSupabaseAdminClient();

  // Bekreft at brukeren er i samme familie
  const { data: targetMembership } = await admin
    .from("family_members")
    .select("role")
    .eq("family_id", membership.family_id)
    .eq("user_id", userId)
    .maybeSingle();

  if (!targetMembership) return NextResponse.json({ error: "Bruker ikke funnet i familien" }, { status: 404 });

  // Oppdater passord
  const { error } = await admin.auth.admin.updateUserById(userId, { password: newPassword });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ ok: true });
}
