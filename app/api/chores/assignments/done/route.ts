// app/api/chores/assignments/done/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendPushToFamily } from "@/lib/push";
import { filterByPref, getParentAdminUserIds } from "@/lib/notificationPrefs";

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

  const body = await req.json().catch(() => null);
  const id = (body?.id ?? "").toString().trim();
  const done: boolean = body?.done !== false;

  if (!id) return NextResponse.json({ error: "Mangler id" }, { status: 400 });

  const admin = createSupabaseAdminClient();

  // Fetch assignment and family settings in parallel
  const [{ data: existing }, { data: settings }] = await Promise.all([
    admin
      .from("chore_assignments")
      .select("id, title, assigned_to, family_id, required_completions, completion_count, done_at")
      .eq("id", id)
      .eq("family_id", membership.family_id)
      .single(),
    admin
      .from("chore_settings")
      .select("require_verification")
      .eq("family_id", membership.family_id)
      .maybeSingle(),
  ]);

  if (!existing) return NextResponse.json({ error: "Ikke funnet" }, { status: 404 });

  // Only the assigned child or a parent/admin can mark done
  const isOwner = existing.assigned_to === user.id;
  const isParentOrAdmin = ["admin", "parent"].includes(membership.role);
  if (!isOwner && !isParentOrAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const requireVerification = settings?.require_verification ?? true;
  const reqComp: number = (existing.required_completions as number | null) ?? 1;
  const currentCount: number = (existing.completion_count as number | null) ?? 0;

  // Bygg oppdatering
  const now = new Date().toISOString();
  const updatePayload: Record<string, unknown> = {};

  if (done) {
    // Increment completion count; mark done_at only when target reached
    const newCount = currentCount + 1;
    const isNowDone = newCount >= reqComp;
    updatePayload.completion_count = newCount;
    updatePayload.done_at = isNowDone ? now : null;
    if (isNowDone && !requireVerification) {
      updatePayload.verified_at = now;
      updatePayload.verified_by = user.id;
    }
  } else {
    // Reset: unmark and clear counter
    updatePayload.completion_count = 0;
    updatePayload.done_at = null;
    updatePayload.verified_at = null;
    updatePayload.verified_by = null;
  }

  const { data, error } = await admin
    .from("chore_assignments")
    .update(updatePayload)
    .eq("id", id)
    .select("id, done_at, verified_at, verified_by, completion_count")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // The task is "just completed" when we incremented and reached the target
  const justCompleted = done && (currentCount + 1) >= reqComp;

  // Push to parents/admins when a task is fully completed
  if (justCompleted) {
    try {
      const taskTitle = existing.title as string | undefined;
      const [{ data: profile }, parents] = await Promise.all([
        admin.from("profiles").select("display_name").eq("id", existing.assigned_to).maybeSingle(),
        getParentAdminUserIds(admin, membership.family_id),
      ]);
      const name = (profile?.display_name as string | null) || "Barnet";

      if (requireVerification) {
        // Task needs parent approval — use task_needs_verification pref
        const targets = await filterByPref(admin, parents, "task_needs_verification");
        if (targets.length) {
          await sendPushToFamily(
            membership.family_id,
            {
              title: "Oppgave venter på godkjenning",
              body: taskTitle ? `${name}: "${taskTitle}"` : `${name} har utført en oppgave`,
              url: "/ukepenger",
            },
            targets
          );
        }
      } else {
        // Task auto-verified — use task_completed pref
        const targets = await filterByPref(admin, parents, "task_completed");
        if (targets.length) {
          await sendPushToFamily(
            membership.family_id,
            {
              title: "Oppgave utført",
              body: taskTitle ? `${name}: "${taskTitle}"` : `${name} har utført en oppgave`,
              url: "/ukepenger",
            },
            targets
          );
        }
      }
    } catch {
      // Non-critical
    }
  }

  return NextResponse.json({ ok: true, assignment: data });
}
