// app/api/billing/status/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { effectiveStatus } from "@/lib/subscription";

export const runtime = "nodejs";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: me } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!me) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const admin = createSupabaseAdminClient();
  const { data: sub } = await admin
    .from("family_subscriptions")
    .select("status, plan, trial_ends_at, current_period_end, grace_period_end, admin_user_id, cancelled_at")
    .eq("family_id", me.family_id)
    .maybeSingle();

  // Find admin display name for non-admin members
  let adminName: string | null = null;
  if (me.role !== "admin" && sub?.admin_user_id) {
    const { data: prof } = await admin
      .from("profiles")
      .select("display_name")
      .eq("id", sub.admin_user_id)
      .maybeSingle();
    adminName = (prof?.display_name as string | null) ?? null;
  }

  return NextResponse.json({
    status: effectiveStatus(sub),
    plan: sub?.plan ?? "freemium",
    trial_ends_at: sub?.trial_ends_at ?? null,
    current_period_end: sub?.current_period_end ?? null,
    grace_period_end: sub?.grace_period_end ?? null,
    cancelled_at: sub?.cancelled_at ?? null,
    role: me.role,
    adminName,
  });
}
