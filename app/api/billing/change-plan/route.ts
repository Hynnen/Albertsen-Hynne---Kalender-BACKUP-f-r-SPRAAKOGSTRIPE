// app/api/billing/change-plan/route.ts
// Admin bytter mellom planer.
// Oppretter ny Vipps-avtale som "pending" — stopper ikke den gamle før ny er godkjent i Vipps.
// Dette forhindrer at bruker mister abonnementet hvis de avbryter i Vipps.
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createVippsAgreementNoTrial, PLANS, type VippsPlan } from "@/lib/vipps";
import { logSubEvent } from "@/lib/subscriptionEvents";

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
  if (!PLANS[plan]) return NextResponse.json({ error: "Ugyldig plan" }, { status: 400 });

  const admin = createSupabaseAdminClient();
  const { data: sub } = await admin
    .from("family_subscriptions")
    .select("vipps_agreement_id, plan, status")
    .eq("family_id", me.family_id)
    .maybeSingle();

  if (sub?.plan === plan) {
    return NextResponse.json({ error: "Du er allerede på denne planen" }, { status: 400 });
  }

  // Opprett ny avtale — den gamle beholdes inntil brukeren godkjenner den nye
  const orderId = `${me.family_id}-${Date.now()}`;
  const returnUrl = `${process.env.NEXT_PUBLIC_APP_URL}/api/billing/callback?orderId=${orderId}&plan=${plan}&familyId=${me.family_id}&change=1`;

  let agreementId: string;
  let vippsConfirmationUrl: string;

  try {
    const result = await createVippsAgreementNoTrial({ plan, returnUrl, orderId });
    agreementId = result.agreementId;
    vippsConfirmationUrl = result.vippsConfirmationUrl;
  } catch {
    return NextResponse.json({ error: "Klarte ikke å opprette ny Vipps-avtale. Prøv igjen." }, { status: 502 });
  }

  // Lagre ny avtale som "pending" — påvirker ikke nåværende tilgang
  await admin.from("family_subscriptions").update({
    pending_vipps_agreement_id: agreementId,
    pending_plan: plan,
  }).eq("family_id", me.family_id);

  await logSubEvent(admin, me.family_id, "plan_change_initiated", {
    from: sub?.plan ?? null,
    to: plan,
    pendingAgreementId: agreementId,
  });

  return NextResponse.json({ ok: true, vippsConfirmationUrl });
}
