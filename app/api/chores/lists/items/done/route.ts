// app/api/chores/lists/items/done/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendPushToFamily } from "@/lib/push";
import { filterByPref, getParentAdminUserIds } from "@/lib/notificationPrefs";

export const runtime = "nodejs";

async function getMembership(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, userId: string) {
  const { data } = await supabase.from("family_members").select("family_id, role").eq("user_id", userId).limit(1).maybeSingle();
  return data as { family_id: string; role: string } | null;
}

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  const body = await req.json().catch(() => null);
  const itemId = (body?.item_id ?? "").toString().trim();
  const done: boolean = body?.done !== false;
  if (!itemId) return NextResponse.json({ error: "Mangler item_id" }, { status: 400 });
  const admin = createSupabaseAdminClient();
  const { data: item } = await admin.from("chore_list_items").select("id, list_id, title, required_completions, completion_count, done_at").eq("id", itemId).single();
  if (!item) return NextResponse.json({ error: "Ikke funnet" }, { status: 404 });
  const { data: list } = await admin.from("chore_lists").select("id, family_id, assigned_to, title").eq("id", item.list_id).eq("family_id", membership.family_id).single();
  if (!list) return NextResponse.json({ error: "Ikke funnet" }, { status: 404 });
  const isOwner = list.assigned_to === user.id;
  const isParentOrAdmin = ["admin", "parent"].includes(membership.role);
  if (!isOwner && !isParentOrAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { data: settings } = await admin.from("chore_settings").select("require_verification").eq("family_id", membership.family_id).maybeSingle();
  const requireVerification = settings?.require_verification ?? true;
  const reqComp: number = (item.required_completions as number) ?? 1;
  const currentCount: number = (item.completion_count as number) ?? 0;
  const now = new Date().toISOString();
  const updatePayload: Record<string, unknown> = {};
  if (done) {
    const newCount = currentCount + 1;
    updatePayload.completion_count = newCount;
    updatePayload.done_at = newCount >= reqComp ? now : null;
  } else {
    updatePayload.completion_count = 0;
    updatePayload.done_at = null;
  }
  const { data: updatedItem, error: updateErr } = await admin.from("chore_list_items").update(updatePayload).eq("id", itemId).select("id, list_id, completion_count, done_at").single();
  if (updateErr) return NextResponse.json({ error: updateErr.message }, { status: 400 });
  // Re-fetch all items after update to determine if list is fully done
  const { data: allItemsAfter } = await admin.from("chore_list_items").select("done_at").eq("list_id", item.list_id);
  const allDoneAfter = allItemsAfter?.every((i: any) => i.done_at != null) ?? false;
  const listUpdate: Record<string, unknown> = {};
  if (done && allDoneAfter) {
    listUpdate.done_at = now;
    if (!requireVerification) { listUpdate.verified_at = now; listUpdate.verified_by = user.id; }
  } else if (!done) {
    listUpdate.done_at = null;
    listUpdate.verified_at = null;
    listUpdate.verified_by = null;
  }
  let updatedList = null;
  if (Object.keys(listUpdate).length > 0) {
    const { data: ul } = await admin.from("chore_lists").update(listUpdate).eq("id", item.list_id).select("id, done_at, verified_at, verified_by").single();
    updatedList = ul;
  } else {
    const { data: currentList } = await admin.from("chore_lists").select("id, done_at, verified_at, verified_by").eq("id", item.list_id).single();
    updatedList = currentList;
  }
  if (done && allDoneAfter) {
    try {
      const [{ data: profile }, parents] = await Promise.all([
        admin.from("profiles").select("display_name").eq("id", list.assigned_to).maybeSingle(),
        getParentAdminUserIds(admin, membership.family_id),
      ]);
      const name = (profile?.display_name as string | null) || "Barnet";
      const listTitle = (list.title as string | null) || "Oppgaveliste";
      if (requireVerification) {
        const targets = await filterByPref(admin, parents, "task_needs_verification");
        if (targets.length) await sendPushToFamily(membership.family_id, { title: "Oppgaveliste venter på godkjenning", body: `${name}: "${listTitle}"`, url: "/ukepenger" }, targets);
      } else {
        const targets = await filterByPref(admin, parents, "task_completed");
        if (targets.length) await sendPushToFamily(membership.family_id, { title: "Oppgaveliste fullført", body: `${name}: "${listTitle}"`, url: "/ukepenger" }, targets);
      }
    } catch { /* Non-critical */ }
  }
  return NextResponse.json({ ok: true, item: updatedItem, list: updatedList });
}
