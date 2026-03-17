// app/api/chores/assignments/verify/route.ts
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

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (!["admin", "parent"].includes(membership.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const id = (body?.id ?? "").toString().trim();
  if (!id) return NextResponse.json({ error: "Mangler id" }, { status: 400 });

  const overrideValue = body?.override_value != null ? parseFloat(body.override_value) : null;
  const now = new Date().toISOString();
  const updateFields: Record<string, unknown> = { verified_at: now, verified_by: user.id, done_at: now };
  if (overrideValue !== null && !isNaN(overrideValue) && overrideValue >= 0) updateFields.value = overrideValue;

  const admin = createSupabaseAdminClient();

  const { data, error } = await admin
    .from("chore_assignments")
    .update(updateFields)
    .eq("id", id)
    .eq("family_id", membership.family_id)
    .select("id, verified_at, verified_by, value, assigned_to, done_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!data) return NextResponse.json({ error: "Ikke funnet" }, { status: 404 });
  return NextResponse.json({ ok: true, assignment: data });
}
