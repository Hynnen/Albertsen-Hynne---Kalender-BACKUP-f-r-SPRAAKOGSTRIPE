// app/api/admin/members/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const supabase = await createSupabaseServerClient();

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
    .select("user_id, role, created_at, can_propose_chores")
    .eq("family_id", familyId)
    .order("created_at", { ascending: true });

  if (mErr) return NextResponse.json({ error: mErr.message }, { status: 400 });

  const userIds = (members ?? []).map((m) => m.user_id);

  const adminClient = createSupabaseAdminClient();

  // Hent e-post fra auth.users (pålitelig kilde, omgår profiles-kolonner som mangler)
  const authById: Record<string, { email: string | null; display_name: string | null }> = {};
  if (userIds.length) {
    const { data: authList } = await adminClient.auth.admin.listUsers({ perPage: 1000 });
    for (const u of authList?.users ?? []) {
      if (userIds.includes(u.id)) {
        authById[u.id] = {
          email: u.email ?? null,
          display_name: u.user_metadata?.display_name ?? null,
        };
      }
    }
  }

  // Hent display_name, username og vipps_number fra profiles (uten email-kolonne)
  let profilesById: Record<string, any> = {};
  if (userIds.length) {
    let { data: profiles, error: profileErr } = await adminClient
      .from("profiles")
      .select("id, display_name, username, vipps_number, last_seen_at")
      .in("id", userIds);

    if (profileErr) {
      // vipps_number/last_seen_at-kolonnen mangler kanskje – prøv uten den
      const { data: fallback } = await adminClient
        .from("profiles")
        .select("id, display_name, username")
        .in("id", userIds);
      profiles = fallback as typeof profiles;
    }

    if (profiles) {
      profilesById = Object.fromEntries(profiles.map((p: any) => [p.id, p]));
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
    const a = authById[m.user_id];
    const email = a?.email ?? null;
    // Visningsnavn: profiles.display_name → auth.user_metadata.display_name (barnkontoer) → e-postprefix
    const displayName = p?.display_name
      ?? a?.display_name
      ?? (email && !email.endsWith(".intern") ? email.split("@")[0] : null)
      ?? null;
    return {
      user_id: m.user_id,
      role: m.role,
      created_at: m.created_at,
      email,
      display_name: displayName,
      username: p?.username ?? null,
      name: null,
      vipps_number: p?.vipps_number ?? null,
      calendar: calendarByUserId[m.user_id] ?? null,
      can_propose_chores: m.can_propose_chores ?? false,
      last_seen_at: p?.last_seen_at ?? null,
    };
  });

  return NextResponse.json({ familyId, members: out });
}
