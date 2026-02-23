// app/api/chores/assignments/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

async function getMembership(supabase: ReturnType<typeof createSupabaseServerClient>, userId: string) {
  const { data } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  return data as { family_id: string; role: string } | null;
}

// GET: list assignments for a week (?week_start=YYYY-MM-DD) or all if no param
export async function GET(req: Request) {
  const supabase = createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const weekStart = searchParams.get("week_start");

  const admin = createSupabaseAdminClient();
  let query = admin
    .from("chore_assignments")
    .select("id, title, value, assigned_to, assigned_by, week_start, done_at, verified_at, verified_by, template_id, created_at")
    .eq("family_id", membership.family_id)
    .order("created_at", { ascending: true });

  if (weekStart) query = query.eq("week_start", weekStart);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data ?? []);
}

// POST: create assignment (parent/admin only)
export async function POST(req: Request) {
  const supabase = createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (!["admin", "parent"].includes(membership.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const title = (body?.title ?? "").toString().trim();
  const value = parseFloat(body?.value ?? "0") || 0;
  const assignedTo = (body?.assigned_to ?? "").toString().trim();
  const weekStart = (body?.week_start ?? "").toString().trim();
  const templateId = body?.template_id ?? null;

  if (!title) return NextResponse.json({ error: "Mangler tittel" }, { status: 400 });
  if (!assignedTo) return NextResponse.json({ error: "Mangler assigned_to" }, { status: 400 });
  if (!weekStart) return NextResponse.json({ error: "Mangler week_start" }, { status: 400 });

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("chore_assignments")
    .insert({
      family_id: membership.family_id,
      title,
      value,
      assigned_to: assignedTo,
      assigned_by: user.id,
      week_start: weekStart,
      template_id: templateId,
    })
    .select("id, title, value, assigned_to, assigned_by, week_start, done_at, verified_at, verified_by, template_id, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, assignment: data });
}
