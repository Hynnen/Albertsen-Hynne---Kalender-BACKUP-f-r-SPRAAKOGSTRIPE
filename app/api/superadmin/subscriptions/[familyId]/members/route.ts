// app/api/superadmin/subscriptions/[familyId]/members/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

function isSuperAdmin(email: string | undefined | null): boolean {
  const sa = process.env.SUPERADMIN_EMAIL ?? "";
  return !!(sa && email === sa);
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ familyId: string }> }
) {
  const { familyId } = await params;

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !isSuperAdmin(user.email)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const admin = createSupabaseAdminClient();

  // Hent alle familiemedlemmer
  const { data: members, error } = await admin
    .from("family_members")
    .select("user_id, role, created_at")
    .eq("family_id", familyId)
    .order("created_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const userIds = (members ?? []).map((m) => m.user_id as string);
  if (userIds.length === 0) return NextResponse.json({ members: [] });

  // Hent auth.users for e-post og last_sign_in_at
  const { data: authList } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const authById: Record<string, { email: string | null; lastSignIn: string | null; displayName: string | null }> = {};
  for (const u of authList?.users ?? []) {
    if (userIds.includes(u.id)) {
      authById[u.id] = {
        email: u.email ?? null,
        lastSignIn: u.last_sign_in_at ?? null,
        displayName: u.user_metadata?.display_name ?? null,
      };
    }
  }

  // Hent display_name og last_seen_at fra profiles
  const { data: profiles } = await admin
    .from("profiles")
    .select("id, display_name, last_seen_at")
    .in("id", userIds);

  const profilesById: Record<string, { displayName: string | null; lastSeenAt: string | null }> = {};
  for (const p of profiles ?? []) {
    profilesById[p.id as string] = {
      displayName: (p.display_name as string | null) ?? null,
      lastSeenAt: (p.last_seen_at as string | null) ?? null,
    };
  }

  const out = (members ?? []).map((m) => {
    const a = authById[m.user_id as string];
    const p = profilesById[m.user_id as string];
    const email = a?.email ?? null;
    const isChild = email?.endsWith(".intern") ?? false;

    const displayName =
      p?.displayName ??
      a?.displayName ??
      (email && !isChild ? email.split("@")[0] : null) ??
      "Ukjent";

    // Rolle-visning
    let roleLabel: string;
    if ((m.role as string) === "admin") roleLabel = "Admin";
    else if ((m.role as string) === "child") roleLabel = "Barn";
    else if (isChild) roleLabel = "Barn";
    else roleLabel = "Foreldre";

    // Sist sett: profiles.last_seen_at er ferskest, fall back til auth.last_sign_in_at
    const lastSeen = p?.lastSeenAt ?? a?.lastSignIn ?? null;

    return {
      userId: m.user_id as string,
      displayName,
      role: m.role as string,
      roleLabel,
      email: isChild ? null : email,
      lastSeen,
      joinedAt: m.created_at as string,
    };
  });

  return NextResponse.json({ members: out });
}
