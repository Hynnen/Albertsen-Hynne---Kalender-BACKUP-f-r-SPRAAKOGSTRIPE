// app/api/admin/members/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const supabase = createSupabaseServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Finn familie + min rolle
  const { data: myMembership, error: myErr } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (myErr) return NextResponse.json({ error: myErr.message }, { status: 400 });
  if (!myMembership) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (myMembership.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const familyId = myMembership.family_id;

  // Hent alle medlemmer i familien (RLS + policy tillater dette for admin)
  const { data: members, error: mErr } = await supabase
    .from("family_members")
    .select("user_id, role, created_at")
    .eq("family_id", familyId)
    .order("created_at", { ascending: true });

  if (mErr) return NextResponse.json({ error: mErr.message }, { status: 400 });

  const userIds = (members ?? []).map((m) => m.user_id);

  // Bruk adminClient for å omgå RLS på profiles-tabellen
  const adminClient = createSupabaseAdminClient();

  let profilesById: Record<string, any> = {};
  if (userIds.length) {
    const { data: profiles } = await adminClient
      .from("profiles")
      .select("id, email, display_name, username, vipps_number")
      .in("id", userIds);

    if (profiles) {
      profilesById = Object.fromEntries(profiles.map((p: any) => [p.id, p]));
    }

    // Fallback: hent display_name fra auth.users metadata for brukere uten profil
    const missingIds = userIds.filter((id) => !profilesById[id]?.display_name);
    if (missingIds.length) {
      await Promise.all(missingIds.map(async (id) => {
        const { data: authUser } = await adminClient.auth.admin.getUserById(id);
        if (authUser?.user) {
          profilesById[id] = {
            ...profilesById[id],
            id,
            email: authUser.user.email ?? null,
            display_name: authUser.user.user_metadata?.display_name ?? null,
          };
        }
      }));
    }
  }

  // Hent kalendere med owner_user_id for denne familien
  let calendarByUserId: Record<string, { id: string; summary: string }> = {};
  if (userIds.length) {
    const { data: cals } = await adminClient
      .from("calendars")
      .select("id, summary, owner_user_id")
      .eq("family_id", familyId)
      .not("owner_user_id", "is", null);

    if (cals) {
      for (const c of cals) {
        if (c.owner_user_id) calendarByUserId[c.owner_user_id] = { id: c.id, summary: c.summary };
      }
    }
  }

  const out = (members ?? []).map((m) => {
    const p = profilesById[m.user_id];
    const email = p?.email ?? null;
    // Avled visningsnavn fra e-post hvis display_name ikke er satt
    // (ikke for syntetiske .intern-adresser til barnkontoer)
    const derivedName = email && !email.endsWith(".intern")
      ? email.split("@")[0]
      : null;
    return {
      user_id: m.user_id,
      role: m.role,
      created_at: m.created_at,
      email,
      display_name: p?.display_name ?? derivedName ?? null,
      username: p?.username ?? null,
      name: p?.full_name ?? p?.name ?? null,
      vipps_number: p?.vipps_number ?? null,
      calendar: calendarByUserId[m.user_id] ?? null,
    };
  });

  return NextResponse.json({ familyId, members: out });
}
