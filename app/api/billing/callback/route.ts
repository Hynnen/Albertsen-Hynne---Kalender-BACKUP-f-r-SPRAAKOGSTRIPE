// app/api/billing/callback/route.ts
// Kalles av Vipps etter at bruker godkjenner/avviser avtalen.
// ?change=1 → planbytte: stopp gammel avtale og aktiver ny.
// Uten change → ny abonnement: sett trialing med 14-dagers prøveperiode.
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getVippsAgreement, stopVippsAgreement } from "@/lib/vipps";
import { logSubEvent } from "@/lib/subscriptionEvents";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const orderId  = searchParams.get("orderId")  ?? "";
  const plan     = searchParams.get("plan")      ?? "";
  const familyId = searchParams.get("familyId") ?? "";
  const vippsStatus = searchParams.get("status") ?? "";
  const isChange = searchParams.get("change") === "1";

  if (!orderId || !familyId) {
    return NextResponse.redirect(new URL("/billing?error=invalid_callback", req.url));
  }

  const admin = createSupabaseAdminClient();

  const { data: sub } = await admin
    .from("family_subscriptions")
    .select("vipps_agreement_id, status, current_period_end")
    .eq("family_id", familyId)
    .maybeSingle();

  // For planbytte henter vi pending-felter separat (de kan mangle i schema-cache)
  let pendingAgreementId: string | null = null;
  let pendingPlan: string | null = null;
  if (isChange) {
    const { data: pendingSub } = await admin
      .from("family_subscriptions")
      .select("pending_vipps_agreement_id, pending_plan")
      .eq("family_id", familyId)
      .maybeSingle()
      .then((r) => r, () => ({ data: null }));
    pendingAgreementId = (pendingSub as any)?.pending_vipps_agreement_id ?? null;
    pendingPlan = (pendingSub as any)?.pending_plan ?? null;
  }

  // Hvilken agreement-ID verifiserer vi?
  const agreementToVerify = isChange
    ? pendingAgreementId
    : (sub?.vipps_agreement_id as string | null);

  if (!agreementToVerify) {
    return NextResponse.redirect(new URL("/billing?error=not_found", req.url));
  }

  // Vipps signaliserte avvisning direkte i URL
  if (vippsStatus === "STOPPED" || vippsStatus === "EXPIRED") {
    await handleRejected(admin, familyId, isChange, sub);
    return NextResponse.redirect(new URL("/billing?cancelled=1", req.url));
  }

  // Verifiser med Vipps API
  let agreement;
  try {
    agreement = await getVippsAgreement(agreementToVerify);
  } catch {
    return NextResponse.redirect(new URL("/billing?error=vipps_error", req.url));
  }

  if (agreement.status === "ACTIVE" || agreement.status === "PENDING") {
    if (isChange) {
      await handlePlanChangeApproved(admin, familyId, sub, plan, pendingAgreementId, pendingPlan);
    } else {
      await handleNewSubscriptionApproved(admin, familyId, plan);
    }
    return NextResponse.redirect(new URL("/billing?subscribed=1", req.url));
  }

  // Avvist
  await handleRejected(admin, familyId, isChange, sub);
  return NextResponse.redirect(new URL("/billing?cancelled=1", req.url));
}

// ── Ny abonnement godkjent ────────────────────────────────────────────────────
async function handleNewSubscriptionApproved(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  familyId: string,
  plan: string
) {
  const trialEnd = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  await admin.from("family_subscriptions").update({
    status: "trialing",
    plan: plan || null,
    trial_ends_at: trialEnd,
    current_period_end: trialEnd,
    grace_period_end: null,
    cancelled_at: null,
    cancellation_data_delete_at: null,
  }).eq("family_id", familyId);
  await logSubEvent(admin, familyId, "subscription_started", { plan, trialEnd });
}

// ── Planbytte godkjent ────────────────────────────────────────────────────────
async function handlePlanChangeApproved(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  familyId: string,
  sub: Record<string, unknown> | null,
  newPlan: string,
  pendingAgreementId: string | null,
  pendingPlan: string | null,
) {
  const oldAgreementId = sub?.vipps_agreement_id as string | null;
  const newAgreementId = pendingAgreementId;
  const resolvedPlan   = newPlan || pendingPlan || null;

  // Stopp gammel avtale (nå som ny er godkjent)
  if (oldAgreementId) {
    await stopVippsAgreement(oldAgreementId).catch(() => {});
  }

  // Aktiver ny avtale — behold current_period_end hvis den er i fremtiden
  const now = new Date();
  const existingEnd = sub?.current_period_end as string | null;
  const keepEnd = existingEnd && new Date(existingEnd) > now ? existingEnd : null;

  await admin.from("family_subscriptions").update({
    status: "active",
    plan: resolvedPlan,
    vipps_agreement_id: newAgreementId,
    pending_vipps_agreement_id: null,
    pending_plan: null,
    grace_period_end: null,
    cancelled_at: null,
    cancellation_data_delete_at: null,
    ...(keepEnd ? {} : { current_period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() }),
  }).eq("family_id", familyId);

  await logSubEvent(admin, familyId, "plan_changed", {
    from: sub?.plan as string | null,
    to: resolvedPlan,
    oldAgreementId,
    newAgreementId,
  });
}

// ── Avvist / kansellert ───────────────────────────────────────────────────────
async function handleRejected(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  familyId: string,
  isChange: boolean,
  sub: Record<string, unknown> | null
) {
  if (isChange) {
    // Planbytte avvist — behold gammel avtale og status
    await admin.from("family_subscriptions").update({
      pending_vipps_agreement_id: null,
      pending_plan: null,
    }).eq("family_id", familyId);
    await logSubEvent(admin, familyId, "plan_change_rejected", {});
  } else {
    // Nytt abonnement avvist — tilbake til freemium
    await admin.from("family_subscriptions").update({
      status: "freemium",
      vipps_agreement_id: null,
      plan: "freemium",
    }).eq("family_id", familyId);
    await logSubEvent(admin, familyId, "subscription_rejected", {});
  }
}
