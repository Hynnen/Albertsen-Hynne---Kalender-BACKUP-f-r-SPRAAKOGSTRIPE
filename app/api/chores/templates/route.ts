// app/api/chores/templates/route.ts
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

function isParentOrAdmin(role: string) {
  return ["admin", "parent"].includes(role);
}

// GET: list templates
export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("chore_templates")
    .select("id, title, default_value, created_at")
    .eq("family_id", membership.family_id)
    .order("title", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data ?? []);
}

// POST: create template
export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (!isParentOrAdmin(membership.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const title = (body?.title ?? "").toString().trim();
  const defaultValue = parseFloat(body?.default_value ?? "0") || 0;

  if (!title) return NextResponse.json({ error: "Mangler tittel" }, { status: 400 });

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("chore_templates")
    .insert({ family_id: membership.family_id, title, default_value: defaultValue, created_by: user.id })
    .select("id, title, default_value, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, template: data });
}
