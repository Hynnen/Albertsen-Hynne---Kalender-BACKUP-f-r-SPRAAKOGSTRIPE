// app/api/chores/proposals/review/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendPushToFamily } from "@/lib/push";
import { filterByPref } from "@/lib/notificationPrefs";

export const runtime = "nodejs";

// Beregn mandag i inneværende uke (YYYY-MM-DD)
function currentWeekStart(): string {
  const now = new Date();
  const day = now.getDay(); // 0=søn, 1=man, ...
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diff);
  return monday.toISOString().slice(0, 10);
}

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: membership } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (!["admin", "parent"].includes(membership.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const id = (body?.id ?? "").toString().trim();
  const status: string = (body?.status ?? "").toString().trim();
  const finalValue = body?.final_value != null ? parseFloat(body.final_value) : null;
  const reviewNote = (body?.review_note ?? "").toString().trim() || null;
  const repeatWeekly = body?.repeat_weekly === true;
  const bodyRequiredCompletions = body?.required_completions != null ? Math.max(1, parseInt(body.required_completions) || 1) : null;

  if (!id) return NextResponse.json({ error: "Mangler id" }, { status: 400 });
  if (!["approved", "rejected"].includes(status)) {
    return NextResponse.json({ error: "Status må være 'approved' eller 'rejected'" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();

  // Hent proposal og verifiser tilhørighet
  const { data: proposal } = await admin
    .from("chore_proposals")
    .select("id, family_id, proposed_by, title, suggested_value, required_completions, status")
    .eq("id", id)
    .eq("family_id", membership.family_id)
    .maybeSingle();

  if (!proposal) return NextResponse.json({ error: "Forslag ikke funnet" }, { status: 404 });
  if (proposal.status !== "pending") {
    return NextResponse.json({ error: "Forslaget er allerede behandlet" }, { status: 409 });
  }

  const now = new Date().toISOString();

  // Oppdater proposal
  const { error: updateError } = await admin
    .from("chore_proposals")
    .update({
      status,
      reviewed_by: user.id,
      reviewed_at: now,
      final_value: finalValue,
      review_note: reviewNote,
    })
    .eq("id", id);

  if (updateError) return NextResponse.json({ error: updateError.message }, { status: 400 });

  // Hvis godkjent: opprett assignment for valgt uke (eller inneværende uke som fallback)
  let assignment = null;
  if (status === "approved") {
    const value = finalValue != null && !isNaN(finalValue) ? finalValue : proposal.suggested_value;
    const title = body?.final_title?.toString().trim() || proposal.title;
    const weekStartRaw = (body?.week_start ?? "").toString().trim();
    const weekStart = /^\d{4}-\d{2}-\d{2}$/.test(weekStartRaw) ? weekStartRaw : currentWeekStart();

    const requiredCompletions = bodyRequiredCompletions ?? (proposal.required_completions as number | null) ?? 1;
    const { data: newAssignment, error: assignError } = await admin
      .from("chore_assignments")
      .insert({
        family_id: membership.family_id,
        title,
        value,
        assigned_to: proposal.proposed_by,
        assigned_by: user.id,
        week_start: weekStart,
        repeat_weekly: repeatWeekly,
        required_completions: requiredCompletions,
        completion_count: 0,
      })
      .select("id, title, value, assigned_to, assigned_by, week_start, done_at, verified_at, verified_by, template_id, created_at, repeat_weekly, recurring_source_id, required_completions, completion_count")
      .single();

    if (assignError) return NextResponse.json({ error: assignError.message }, { status: 400 });
    assignment = newAssignment;
  }

  // Push to the child who proposed (awaited so Vercel doesn't kill the function early)
  try {
    const proposedBy = proposal.proposed_by as string;
    const targets = await filterByPref(admin, [proposedBy], "proposal_reviewed");
    if (targets.length) {
      const taskTitle = (body?.final_title?.toString().trim() || proposal.title) as string;
      const isApproved = status === "approved";
      await sendPushToFamily(
        membership.family_id,
        {
          title: isApproved ? "Oppgaveforslag godkjent" : "Oppgaveforslag avslått",
          body: `"${taskTitle}"${reviewNote ? `: ${reviewNote}` : ""}`,
          url: "/ukepenger",
        },
        targets
      );
    }
  } catch {
    // Non-critical
  }

  return NextResponse.json({ ok: true, assignment });
}
