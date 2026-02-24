// app/api/chores/children/route.ts
// Returnerer alle familiemedlemmer med rolle 'child' + display_name
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function GET() {
  const supabase = createSupabaseServerClient();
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
    .select("user_id")
    .eq("family_id", membership.family_id)
    .eq("role", "child");

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!childMembers || childMembers.length === 0) return NextResponse.json([]);

  const childIds = childMembers.map((m: { user_id: string }) => m.user_id);

  // Hent display_name + vipps_number fra profiles
  const { data: profiles } = await admin
    .from("profiles")
    .select("id, display_name, vipps_number")
    .in("id", childIds);

  const profileMap = new Map((profiles ?? []).map((p: { id: string; display_name: string | null; vipps_number: string | null }) => [p.id, p]));

  // Fallback: hent display_name fra auth.users metadata for barn uten profil
  const missingIds = childIds.filter((id) => !profileMap.get(id)?.display_name);
  if (missingIds.length) {
    await Promise.all(missingIds.map(async (id) => {
      const { data: authUser } = await admin.auth.admin.getUserById(id);
      if (authUser?.user) {
        profileMap.set(id, {
          id,
          display_name: authUser.user.user_metadata?.display_name ?? null,
          vipps_number: null,
        });
      }
    }));
  }

  const children = childIds.map((id: string) => {
    const p = profileMap.get(id);
    return {
      user_id: id,
      display_name: p?.display_name ?? "Ukjent",
      vipps_number: p?.vipps_number ?? null,
    };
  });

  return NextResponse.json(children);
}
