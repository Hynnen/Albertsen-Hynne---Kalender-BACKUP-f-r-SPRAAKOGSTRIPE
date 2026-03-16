// app/api/pantry/locations/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSubStatus, isPaid } from "@/lib/subscription";

export const runtime = "nodejs";

async function getMembership(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, userId: string) {
  const { data } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  return data as { family_id: string; role: string } | null;
}

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const subStatus = await getSubStatus(membership.family_id);
  if (!isPaid(subStatus)) {
    return NextResponse.json(
      { error: "Matlager krever betalt abonnement. Oppgrader for å bruke denne funksjonen.", freemium: true },
      { status: 403 }
    );
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("pantry_locations")
    .select("id, name, is_default, sort_order, check_on_shopping, created_at")
    .eq("family_id", membership.family_id)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data ?? []);
}

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const subStatus2 = await getSubStatus(membership.family_id);
  if (!isPaid(subStatus2)) {
    return NextResponse.json(
      { error: "Matlager krever betalt abonnement. Oppgrader for å bruke denne funksjonen.", freemium: true },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const name = (body?.name ?? "").toString().trim();
  if (!name) return NextResponse.json({ error: "Mangler navn" }, { status: 400 });

  const admin = createSupabaseAdminClient();

  // Check if this is the first location — make it default
  const { count } = await admin
    .from("pantry_locations")
    .select("id", { count: "exact", head: true })
    .eq("family_id", membership.family_id);

  const isFirst = (count ?? 0) === 0;

  const { data, error } = await admin
    .from("pantry_locations")
    .insert({
      family_id: membership.family_id,
      name,
      is_default: isFirst,
      sort_order: (count ?? 0) * 10,
    })
    .select("id, name, is_default, sort_order, check_on_shopping, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, location: data });
}
