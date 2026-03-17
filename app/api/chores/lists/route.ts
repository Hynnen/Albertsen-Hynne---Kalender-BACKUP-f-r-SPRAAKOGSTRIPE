// app/api/chores/lists/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendPushToFamily } from "@/lib/push";
import { filterByPref } from "@/lib/notificationPrefs";

export const runtime = "nodejs";

const LIST_SELECT = "id, title, value, assigned_to, assigned_by, week_start, done_at, verified_at, verified_by, created_at, repeat_weekly, recurring_source_id";
const ITEM_SELECT = "id, list_id, title, required_completions, completion_count, done_at, sort_order, created_at";

async function getMembership(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, userId: string) {
  const { data } = await supabase.from("family_members").select("family_id, role").eq("user_id", userId).limit(1).maybeSingle();
  return data as { family_id: string; role: string } | null;
}

function currentWeekStart(): string {
  const now = new Date();
  const day = now.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diff);
  return monday.toISOString().slice(0, 10);
}

async function materializeRecurringLists(admin: ReturnType<typeof createSupabaseAdminClient>, familyId: string, targetWeek: string) {
  const { data: recurring } = await admin
    .from("chore_lists")
    .select("id, title, value, assigned_to, assigned_by, week_start, recurring_source_id")
    .eq("family_id", familyId)
    .eq("repeat_weekly", true)
    .lt("week_start", targetWeek)
    .order("week_start", { ascending: false });

  if (!recurring?.length) return;

  const chainMap = new Map<string, { title: string | null; value: number; assigned_to: string; assigned_by: string; source_list_id: string }>();
  for (const l of recurring) {
    const rootId: string = (l.recurring_source_id as string | null) ?? l.id;
    if (!chainMap.has(rootId)) {
      chainMap.set(rootId, { title: l.title as string | null, value: l.value, assigned_to: l.assigned_to, assigned_by: l.assigned_by, source_list_id: l.id });
    }
  }
  if (chainMap.size === 0) return;

  const { data: existing } = await admin.from("chore_lists").select("id, recurring_source_id, repeat_weekly").eq("family_id", familyId).eq("week_start", targetWeek);
  const coveredRoots = new Set<string>();
  for (const e of existing ?? []) {
    if (e.recurring_source_id) coveredRoots.add(e.recurring_source_id);
    else if (e.repeat_weekly) coveredRoots.add(e.id);
  }

  for (const [rootId, d] of chainMap) {
    if (coveredRoots.has(rootId)) continue;
    const { data: newList } = await admin.from("chore_lists").insert({
      family_id: familyId, title: d.title, value: d.value,
      assigned_to: d.assigned_to, assigned_by: d.assigned_by,
      week_start: targetWeek, repeat_weekly: true, recurring_source_id: rootId,
    }).select("id").single();
    if (!newList) continue;
    const { data: sourceItems } = await admin.from("chore_list_items").select(ITEM_SELECT).eq("list_id", d.source_list_id).order("sort_order");
    if (sourceItems?.length) {
      await admin.from("chore_list_items").insert(
        sourceItems.map((item: any) => ({ list_id: newList.id, title: item.title, required_completions: item.required_completions, completion_count: 0, sort_order: item.sort_order }))
      );
    }
  }
}

export async function GET(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  const { searchParams } = new URL(req.url);
  const weekStart = searchParams.get("week_start");
  const admin = createSupabaseAdminClient();
  if (weekStart && weekStart >= currentWeekStart()) {
    await materializeRecurringLists(admin, membership.family_id, weekStart);
  }
  let query = admin.from("chore_lists").select(`${LIST_SELECT}, items:chore_list_items(${ITEM_SELECT})`).eq("family_id", membership.family_id).order("created_at", { ascending: true });
  if (weekStart) query = query.eq("week_start", weekStart);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data ?? []);
}

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (!["admin", "parent"].includes(membership.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = await req.json().catch(() => null);
  const title = (body?.title ?? "").toString().trim() || null;
  const value = parseFloat(body?.value ?? "0") || 0;
  const assignedTo = (body?.assigned_to ?? "").toString().trim();
  const weekStart = (body?.week_start ?? "").toString().trim();
  const repeatWeekly = body?.repeat_weekly === true;
  const rawItems: { title: string; required_completions: number }[] = Array.isArray(body?.items) ? body.items : [];
  if (!assignedTo) return NextResponse.json({ error: "Mangler assigned_to" }, { status: 400 });
  if (!weekStart) return NextResponse.json({ error: "Mangler week_start" }, { status: 400 });
  const items = rawItems.map((i, idx) => ({ title: (i.title ?? "").toString().trim(), required_completions: Math.max(1, parseInt(String(i.required_completions)) || 1), sort_order: idx })).filter((i) => i.title.length > 0);
  if (items.length === 0) return NextResponse.json({ error: "Liste må ha minst én oppgave" }, { status: 400 });
  const admin = createSupabaseAdminClient();
  const { data: list, error: listErr } = await admin.from("chore_lists").insert({ family_id: membership.family_id, title, value, assigned_to: assignedTo, assigned_by: user.id, week_start: weekStart, repeat_weekly: repeatWeekly }).select(LIST_SELECT).single();
  if (listErr) return NextResponse.json({ error: listErr.message }, { status: 400 });
  const { data: createdItems, error: itemsErr } = await admin.from("chore_list_items").insert(items.map((i) => ({ list_id: list.id, ...i, completion_count: 0 }))).select(ITEM_SELECT);
  if (itemsErr) return NextResponse.json({ error: itemsErr.message }, { status: 400 });
  try {
    const targets = await filterByPref(admin, [assignedTo], "task_assigned");
    if (targets.length) await sendPushToFamily(membership.family_id, { title: "Ny oppgaveliste", body: title || "Du har fått en ny oppgaveliste", url: "/ukepenger" }, targets);
  } catch { /* Non-critical */ }
  return NextResponse.json({ ok: true, list: { ...list, items: createdItems ?? [] } });
}
