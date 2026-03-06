// app/api/chores/proposals/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendPushToFamily } from "@/lib/push";
import { filterByPref, getParentAdminUserIds } from "@/lib/notificationPrefs";

export const runtime = "nodejs";

async function getMembership(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, userId: string) {
  const { data } = await supabase
    .from("family_members")
    .select("family_id, role, can_propose_chores")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  return data as { family_id: string; role: string; can_propose_chores: boolean } | null;
}

// GET: hent alle forslag for familien + canPropose-flagg for innlogget bruker
export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const admin = createSupabaseAdminClient();
  const { data: proposals, error } = await admin
    .from("chore_proposals")
    .select("id, family_id, proposed_by, title, suggested_value, required_completions, status, reviewed_by, reviewed_at, final_value, review_note, created_at")
    .eq("family_id", membership.family_id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({
    proposals: proposals ?? [],
    canPropose: membership.can_propose_chores ?? false,
  });
}

// POST: barn oppretter forslag (krever can_propose_chores)
export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (!membership.can_propose_chores) {
    return NextResponse.json({ error: "Du har ikke tillatelse til å foreslå oppgaver" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const title = (body?.title ?? "").toString().trim();
  const suggestedValue = parseFloat(body?.suggested_value ?? "0") || 0;
  const requiredCompletions = Math.max(1, parseInt(body?.required_completions ?? "1") || 1);

  if (!title) return NextResponse.json({ error: "Mangler tittel" }, { status: 400 });
  if (title.length > 120) return NextResponse.json({ error: "Tittel er for lang" }, { status: 400 });

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("chore_proposals")
    .insert({
      family_id: membership.family_id,
      proposed_by: user.id,
      title,
      suggested_value: suggestedValue,
      required_completions: requiredCompletions,
    })
    .select("id, family_id, proposed_by, title, suggested_value, required_completions, status, reviewed_by, reviewed_at, final_value, review_note, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Push to parents/admins (awaited so Vercel doesn't kill the function early)
  try {
    const [{ data: profile }, parents] = await Promise.all([
      admin.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
      getParentAdminUserIds(admin, membership.family_id),
    ]);
    const name = (profile?.display_name as string | null) || "Noen";
    const targets = await filterByPref(admin, parents, "task_proposed");
    if (targets.length) {
      await sendPushToFamily(
        membership.family_id,
        { title: "Nytt oppgaveforslag", body: `${name}: "${title}"`, url: "/ukepenger" },
        targets
      );
    }
  } catch {
    // Non-critical
  }

  return NextResponse.json({ ok: true, proposal: data });
}

// DELETE: barn sletter egne gjennomgåtte forslag (ikke pending)
// Body: { ids: string[] } — eller tom for å slette alle egne ikke-pending
export async function DELETE(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const ids: string[] | undefined = Array.isArray(body?.ids) ? body.ids : undefined;

  const admin = createSupabaseAdminClient();
  let query = admin
    .from("chore_proposals")
    .delete()
    .eq("proposed_by", user.id)
    .eq("family_id", membership.family_id)
    .neq("status", "pending"); // kan ikke slette ventende forslag

  if (ids && ids.length > 0) {
    query = query.in("id", ids);
  }

  const { error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
