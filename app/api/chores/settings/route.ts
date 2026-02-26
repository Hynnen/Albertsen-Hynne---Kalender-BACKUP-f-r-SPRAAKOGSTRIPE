// app/api/chores/settings/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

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

// GET: hent innstillinger (returnerer default hvis ingen rad finnes)
export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("chore_settings")
    .select("require_verification, reward_type")
    .eq("family_id", membership.family_id)
    .maybeSingle();

  return NextResponse.json({
    require_verification: data?.require_verification ?? true,
    reward_type: (data?.reward_type as "money" | "other") ?? "money",
  });
}

// POST: lagre innstillinger (kun parent/admin)
export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (!["admin", "parent"].includes(membership.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const requireVerification: boolean = body?.require_verification !== false;
  const rewardType: "money" | "other" = body?.reward_type === "other" ? "other" : "money";

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("chore_settings")
    .upsert(
      { family_id: membership.family_id, require_verification: requireVerification, reward_type: rewardType, updated_at: new Date().toISOString() },
      { onConflict: "family_id" }
    );

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, require_verification: requireVerification, reward_type: rewardType });
}
