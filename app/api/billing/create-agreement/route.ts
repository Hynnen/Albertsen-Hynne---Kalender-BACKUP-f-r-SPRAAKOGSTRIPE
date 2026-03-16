// app/api/billing/create-agreement/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createVippsAgreement, PLANS, type VippsPlan } from "@/lib/vipps";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: me } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!me) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (me.role !== "admin") return NextResponse.json({ error: "Kun administrator kan endre abonnement" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const plan = (body?.plan ?? "") as VippsPlan;
  if (!PLANS[plan]) {
    return NextResponse.json({ error: "Ugyldig plan. Velg monthly, biannual eller annual." }, { status: 400 });
  }

  // Build a unique orderId = familyId + timestamp
  const orderId = `${me.family_id}-${Date.now()}`;
  const returnUrl = `${process.env.NEXT_PUBLIC_APP_URL}/api/billing/callback?orderId=${orderId}&plan=${plan}&familyId=${me.family_id}`;

  const { agreementId, vippsConfirmationUrl } = await createVippsAgreement({
    plan,
    returnUrl,
    orderId,
  });

  // Store pending agreement in DB so callback can verify it
  const admin = createSupabaseAdminClient();
  await admin.from("family_subscriptions").upsert(
    {
      family_id: me.family_id,
      status: "pending",
      plan,
      vipps_agreement_id: agreementId,
      admin_user_id: user.id,
    },
    { onConflict: "family_id" }
  );

  return NextResponse.json({ ok: true, vippsConfirmationUrl });
}
