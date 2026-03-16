// app/api/chores/assignments/repeat/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSubStatus, isPaid } from "@/lib/subscription";

export const runtime = "nodejs";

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
  if (!["admin", "parent"].includes(membership.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const subStatus = await getSubStatus(membership.family_id);
  if (!isPaid(subStatus)) {
    return NextResponse.json(
      { error: "Gjentakende oppgaver krever betalt abonnement. Oppgrader for å bruke denne funksjonen.", freemium: true },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const id = (body?.id ?? "").toString().trim();
  const repeatWeekly = body?.repeatWeekly === true;

  if (!id) return NextResponse.json({ error: "Mangler id" }, { status: 400 });

  const admin = createSupabaseAdminClient();

  // Verifiser at oppgaven tilhører familien
  const { data: assignment } = await admin
    .from("chore_assignments")
    .select("id")
    .eq("id", id)
    .eq("family_id", membership.family_id)
    .maybeSingle();

  if (!assignment) return NextResponse.json({ error: "Oppgave ikke funnet" }, { status: 404 });

  const { error } = await admin
    .from("chore_assignments")
    .update({ repeat_weekly: repeatWeekly })
    .eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
