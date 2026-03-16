// app/api/chores/assignments/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendPushToFamily } from "@/lib/push";
import { filterByPref } from "@/lib/notificationPrefs";
import { getSubStatus, isPaid } from "@/lib/subscription";
import { FREEMIUM } from "@/lib/freemiumLimits";

export const runtime = "nodejs";

const ASSIGNMENT_SELECT =
  "id, title, value, assigned_to, assigned_by, week_start, done_at, verified_at, verified_by, template_id, created_at, repeat_weekly, recurring_source_id, required_completions, completion_count";

async function getMembership(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, userId: string) {
  const { data } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  return data as { family_id: string; role: string } | null;
}

// Beregn mandag i inneværende uke (YYYY-MM-DD)
function currentWeekStart(): string {
  const now = new Date();
  const day = now.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diff);
  return monday.toISOString().slice(0, 10);
}

// Auto-opprett gjentakende oppgaver for targetWeek hvis de ikke finnes ennå
async function materializeRecurring(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  familyId: string,
  targetWeek: string,
) {
  // Hent alle gjentakende assignments fra tidligere uker
  const { data: recurring } = await admin
    .from("chore_assignments")
    .select("id, title, value, assigned_to, assigned_by, template_id, week_start, recurring_source_id, required_completions")
    .eq("family_id", familyId)
    .eq("repeat_weekly", true)
    .lt("week_start", targetWeek)
    .order("week_start", { ascending: false });

  if (!recurring?.length) return;

  // Bygg kart: rootId -> siste assignment i kjeden (allerede sortert desc)
  const chainMap = new Map<string, {
    title: string; value: number; assigned_to: string; assigned_by: string; template_id: string | null; required_completions: number;
  }>();
  for (const a of recurring) {
    const rootId: string = (a.recurring_source_id as string | null) ?? a.id;
    if (!chainMap.has(rootId)) {
      chainMap.set(rootId, {
        title: a.title,
        value: a.value,
        assigned_to: a.assigned_to,
        assigned_by: a.assigned_by,
        template_id: a.template_id ?? null,
        required_completions: (a.required_completions as number | null) ?? 1,
      });
    }
  }
  if (chainMap.size === 0) return;

  // Sjekk hvilke kjeder som allerede finnes i targetWeek
  const { data: existing } = await admin
    .from("chore_assignments")
    .select("id, recurring_source_id, repeat_weekly")
    .eq("family_id", familyId)
    .eq("week_start", targetWeek);

  const coveredRoots = new Set<string>();
  for (const e of existing ?? []) {
    if (e.recurring_source_id) {
      coveredRoots.add(e.recurring_source_id);
    } else if (e.repeat_weekly) {
      // Original oppgaven har havnet i targetWeek (usannsynlig, men defensivt)
      coveredRoots.add(e.id);
    }
  }

  // Sett inn manglende
  const toInsert = [];
  for (const [rootId, d] of chainMap) {
    if (!coveredRoots.has(rootId)) {
      toInsert.push({
        family_id: familyId,
        title: d.title,
        value: d.value,
        assigned_to: d.assigned_to,
        assigned_by: d.assigned_by,
        week_start: targetWeek,
        template_id: d.template_id,
        repeat_weekly: true,
        recurring_source_id: rootId,
        required_completions: d.required_completions,
        completion_count: 0,
      });
    }
  }
  if (toInsert.length > 0) {
    await admin.from("chore_assignments").insert(toInsert);
  }
}

// GET: list assignments for a week (?week_start=YYYY-MM-DD) or all if no param
export async function GET(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const weekStart = searchParams.get("week_start");

  const admin = createSupabaseAdminClient();

  // Auto-opprett gjentakende oppgaver for nåværende uke og fremover
  if (weekStart && weekStart >= currentWeekStart()) {
    await materializeRecurring(admin, membership.family_id, weekStart);
  }

  let query = admin
    .from("chore_assignments")
    .select(ASSIGNMENT_SELECT)
    .eq("family_id", membership.family_id)
    .order("created_at", { ascending: true });

  if (weekStart) query = query.eq("week_start", weekStart);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data ?? []);
}

// POST: create assignment (parent/admin only)
export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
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
  const repeatWeekly = body?.repeat_weekly === true;
  const requiredCompletions = Math.max(1, parseInt(body?.required_completions ?? "1") || 1);

  if (!title) return NextResponse.json({ error: "Mangler tittel" }, { status: 400 });
  if (!assignedTo) return NextResponse.json({ error: "Mangler assigned_to" }, { status: 400 });
  if (!weekStart) return NextResponse.json({ error: "Mangler week_start" }, { status: 400 });

  const admin = createSupabaseAdminClient();

  // Freemium: maks 2 oppgaver, ingen gjentakende, kun inneværende uke
  const subStatus = await getSubStatus(membership.family_id);
  if (!isPaid(subStatus)) {
    if (weekStart !== currentWeekStart()) {
      return NextResponse.json(
        { error: "Freemium-planen tillater kun oppgaver for inneværende uke. Oppgrader for å planlegge fremover.", freemium: true },
        { status: 403 }
      );
    }
    if (repeatWeekly) {
      return NextResponse.json(
        { error: "Gjentakende oppgaver krever betalt abonnement. Oppgrader for å bruke denne funksjonen.", freemium: true },
        { status: 403 }
      );
    }
    const { count } = await admin
      .from("chore_assignments")
      .select("id", { count: "exact", head: true })
      .eq("family_id", membership.family_id)
      .eq("week_start", weekStart);
    if ((count ?? 0) >= FREEMIUM.MAX_CHORE_ASSIGNMENTS) {
      return NextResponse.json(
        { error: `Freemium-planen tillater maks ${FREEMIUM.MAX_CHORE_ASSIGNMENTS} oppgaver per uke. Oppgrader for ubegrenset tilgang.`, freemium: true },
        { status: 403 }
      );
    }
  }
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
      repeat_weekly: repeatWeekly,
      required_completions: requiredCompletions,
      completion_count: 0,
    })
    .select(ASSIGNMENT_SELECT)
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Push to assigned child (awaited so Vercel doesn't kill the function early)
  try {
    const targets = await filterByPref(admin, [assignedTo], "task_assigned");
    if (targets.length) {
      await sendPushToFamily(membership.family_id, { title: "Ny oppgave", body: title, url: "/ukepenger" }, targets);
    }
  } catch {
    // Non-critical
  }

  return NextResponse.json({ ok: true, assignment: data });
}
