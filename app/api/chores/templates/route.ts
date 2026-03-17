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

// GET: list templates (with items for list-type templates)
export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("chore_templates")
    .select("id, title, default_value, required_completions, type, created_at, chore_template_items(id, title, required_completions, sort_order)")
    .eq("family_id", membership.family_id)
    .order("title", { ascending: true });

  if (error) {
    // Fallback if new columns/tables don't exist yet
    const { data: fallback } = await admin
      .from("chore_templates")
      .select("id, title, default_value, created_at")
      .eq("family_id", membership.family_id)
      .order("title", { ascending: true });
    return NextResponse.json((fallback ?? []).map((t: any) => ({ ...t, type: "single", required_completions: 1, items: [] })));
  }

  return NextResponse.json(
    (data ?? []).map((t: any) => ({
      ...t,
      type: t.type ?? "single",
      required_completions: t.required_completions ?? 1,
      items: (t.chore_template_items ?? []).sort((a: any, b: any) => a.sort_order - b.sort_order),
    }))
  );
}

// POST: create template (single or list)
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
  const requiredCompletions = Math.max(1, parseInt(body?.required_completions ?? "1") || 1);
  const type: "single" | "list" = body?.type === "list" ? "list" : "single";
  const items: { title: string; required_completions?: number }[] = Array.isArray(body?.items) ? body.items : [];

  if (!title) return NextResponse.json({ error: "Mangler tittel" }, { status: 400 });
  if (type === "list" && items.length === 0) return NextResponse.json({ error: "Listen må ha minst én oppgave" }, { status: 400 });

  const admin = createSupabaseAdminClient();
  const { data: tmpl, error } = await admin
    .from("chore_templates")
    .insert({ family_id: membership.family_id, title, default_value: defaultValue, required_completions: requiredCompletions, type, created_by: user.id })
    .select("id, title, default_value, required_completions, type, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  let savedItems: any[] = [];
  if (type === "list" && items.length > 0) {
    const rows = items.map((it, idx) => ({
      template_id: tmpl.id,
      title: it.title.trim(),
      required_completions: Math.max(1, parseInt(String(it.required_completions ?? 1)) || 1),
      sort_order: idx,
    })).filter((it) => it.title);

    const { data: insertedItems } = await admin
      .from("chore_template_items")
      .insert(rows)
      .select("id, title, required_completions, sort_order");
    savedItems = insertedItems ?? [];
  }

  return NextResponse.json({ ok: true, template: { ...tmpl, required_completions: tmpl.required_completions ?? 1, items: savedItems } });
}
