// app/api/chores/children/route.ts
// Returnerer alle familiemedlemmer med rolle 'child' + display_name
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: membership } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (!["admin", "parent"].includes(membership.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const admin = createSupabaseAdminClient();

  // Hent alle barn i familien
  const { data: childMembers, error } = await admin
    .from("family_members")
    .select("user_id, can_propose_chores")
    .eq("family_id", membership.family_id)
    .eq("role", "child");

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!childMembers || childMembers.length === 0) return NextResponse.json([]);

  const childIds = childMembers.map((m: { user_id: string; can_propose_chores: boolean }) => m.user_id);
  const proposeMap = new Map(childMembers.map((m: { user_id: string; can_propose_chores: boolean }) => [m.user_id, m.can_propose_chores ?? false]));

  // Hent display_name + vipps_number fra profiles
  let { data: profiles, error: profileErr } = await admin
    .from("profiles")
    .select("id, display_name, vipps_number")
    .in("id", childIds);

  if (profileErr) {
    // vipps_number-kolonnen mangler kanskje – prøv uten den
    const { data: fallback } = await admin
      .from("profiles")
      .select("id, display_name")
      .in("id", childIds);
    profiles = fallback as typeof profiles;
  }

  const profileMap = new Map((profiles ?? []).map((p: { id: string; display_name: string | null; vipps_number?: string | null }) => [p.id, p]));

  // Fallback via auth.users (én samlet listUsers-kall i stedet for N getUserById)
  const missingIds = childIds.filter((id) => !profileMap.get(id)?.display_name);
  if (missingIds.length) {
    const { data: authList } = await admin.auth.admin.listUsers({ perPage: 1000 });
    for (const u of authList?.users ?? []) {
      if (missingIds.includes(u.id)) {
        profileMap.set(u.id, {
          id: u.id,
          display_name: u.user_metadata?.display_name ?? null,
          vipps_number: profileMap.get(u.id)?.vipps_number ?? null,
        });
      }
    }
  }

  const children = childIds.map((id: string) => {
    const p = profileMap.get(id);
    return {
      user_id: id,
      display_name: p?.display_name ?? "Ukjent",
      vipps_number: p?.vipps_number ?? null,
      can_propose_chores: proposeMap.get(id) ?? false,
    };
  });

  return NextResponse.json(children);
}
