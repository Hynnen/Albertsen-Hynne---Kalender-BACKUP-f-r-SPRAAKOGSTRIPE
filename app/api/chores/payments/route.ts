// app/api/chores/payments/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendPushToFamily } from "@/lib/push";
import { filterByPref } from "@/lib/notificationPrefs";

export const runtime = "nodejs";

export async function GET() {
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

  const admin = createSupabaseAdminClient();
  const { data: payments, error } = await admin
    .from("pocket_money_payments")
    .select("id, child_id, paid_by, amount, method, note, paid_at")
    .eq("family_id", membership.family_id)
    .order("paid_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(payments ?? []);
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

  const body = await req.json().catch(() => ({}));
  const childId = (body?.child_id ?? "").toString().trim();
  const amount = parseFloat(body?.amount);
  const method = (body?.method ?? "cash").toString();
  const note = (body?.note ?? "").toString().trim() || null;

  if (!childId) return NextResponse.json({ error: "Mangler child_id" }, { status: 400 });
  if (isNaN(amount) || amount <= 0) return NextResponse.json({ error: "Ugyldig beløp" }, { status: 400 });
  if (!["vipps", "cash", "other"].includes(method)) {
    return NextResponse.json({ error: "Ugyldig metode" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();

  // Verifiser at barnet er i samme familie
  const { data: childMember } = await admin
    .from("family_members")
    .select("user_id")
    .eq("family_id", membership.family_id)
    .eq("user_id", childId)
    .maybeSingle();

  if (!childMember) return NextResponse.json({ error: "Barnet er ikke i familien" }, { status: 404 });

  const { data: payment, error } = await admin
    .from("pocket_money_payments")
    .insert({
      family_id: membership.family_id,
      child_id: childId,
      paid_by: user.id,
      amount,
      method,
      note,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Push to child (awaited so Vercel doesn't kill the function early)
  try {
    const targets = await filterByPref(admin, [childId], "payment_received");
    if (targets.length) {
      const amountStr = amount.toLocaleString("nb-NO", { minimumFractionDigits: 0 }) + " kr";
      await sendPushToFamily(
        membership.family_id,
        { title: "Utbetaling mottatt", body: `Du har mottatt ${amountStr}`, url: "/ukepenger" },
        targets
      );
    }
  } catch {
    // Non-critical
  }

  return NextResponse.json({ ok: true, payment });
}
