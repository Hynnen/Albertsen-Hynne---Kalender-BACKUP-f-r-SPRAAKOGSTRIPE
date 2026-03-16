// app/api/billing/webhook/route.ts
// Handles Vipps Recurring webhook events.
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createHmac, timingSafeEqual } from "crypto";
import { sendEmail } from "@/lib/email";
import { chargeFailed, cancellationConfirmed, paymentReceipt } from "@/lib/emailTemplates";
import { logSubEvent, isEventAlreadyProcessed } from "@/lib/subscriptionEvents";

export const runtime = "nodejs";

function verifySignature(secret: string, payload: string, signature: string): boolean {
  try {
    const expected = createHmac("sha256", secret).update(payload).digest("hex");
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(signature.replace(/^sha256=/, ""), "hex");
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  const secret = process.env.VIPPS_WEBHOOK_SECRET ?? "";

  if (secret) {
    const sig = req.headers.get("x-vipps-signature") ?? req.headers.get("authorization") ?? "";
    const raw = await req.text();
    if (!verifySignature(secret, raw, sig)) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
    return handleWebhook(body);
  }

  const body = await req.json().catch(() => null);
  return handleWebhook(body);
}

async function getAdminEmail(admin: ReturnType<typeof createSupabaseAdminClient>, adminUserId: string | null): Promise<string | null> {
  if (!adminUserId) return null;
  const { data } = await admin.auth.admin.getUserById(adminUserId);
  return data?.user?.email ?? null;
}

async function handleWebhook(body: unknown) {
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const event = body as Record<string, unknown>;
  const eventType  = String(event.eventType ?? event.type ?? "");
  const agreementId = String(event.agreementId ?? (event.agreement as Record<string, unknown> | undefined)?.agreementId ?? "");
  // Vipps bruker 'id' eller 'idempotencyKey' som unik event-ID
  const externalEventId = String(event.id ?? event.idempotencyKey ?? event.eventId ?? "") || undefined;

  if (!agreementId) return NextResponse.json({ ok: true });

  const admin = createSupabaseAdminClient();

  // ── Idempotens: hopp over allerede-behandlede events ───────────────────────
  if (externalEventId && await isEventAlreadyProcessed(admin, externalEventId)) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  const { data: sub } = await admin
    .from("family_subscriptions")
    .select("family_id, plan, admin_user_id, current_period_end, grace_period_end, cancellation_data_delete_at")
    .eq("vipps_agreement_id", agreementId)
    .maybeSingle();

  if (!sub) return NextResponse.json({ ok: true });

  const familyId = sub.family_id as string;
  const now = new Date().toISOString();

  switch (eventType) {
    case "recurring.agreement-activated.v1":
    case "AGREEMENT_ACTIVATED": {
      const periodEnd = nextPeriodEnd(sub.plan as string);
      await admin.from("family_subscriptions").update({
        status: "active",
        trial_ends_at: null,
        current_period_end: periodEnd,
      }).eq("family_id", familyId);
      break;
    }

    case "recurring.agreement-stopped.v1":
    case "AGREEMENT_STOPPED": {
      const stopDate = String(event.eventDate ?? now);
      const dataDeleteAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
      await admin.from("family_subscriptions").update({
        status: "cancelled",
        cancelled_at: stopDate,
        cancellation_data_delete_at: dataDeleteAt,
      }).eq("family_id", familyId);

      // E-post: kansellering bekreftet
      const email = await getAdminEmail(admin, sub.admin_user_id as string | null);
      if (email) {
        const tmpl = cancellationConfirmed({
          currentPeriodEnd: sub.current_period_end as string | null,
          dataDeleteAt,
        });
        await sendEmail({ to: email, ...tmpl }).catch(() => {});
      }
      break;
    }

    case "recurring.charge-reserved.v1":
    case "CHARGE_RESERVED": {
      const chargeAmount = Number((event.charge as Record<string, unknown> | undefined)?.amount ?? 0);
      const periodEnd = nextPeriodEndFromAmount(chargeAmount, sub.plan as string);
      await admin.from("family_subscriptions").update({
        status: "active",
        current_period_end: periodEnd,
        grace_period_end: null,
      }).eq("family_id", familyId);
      break;
    }

    case "recurring.charge-captured.v1":
    case "CHARGE_CAPTURED": {
      const chargeAmount = Number((event.charge as Record<string, unknown> | undefined)?.amount ?? 0);
      const periodEnd = nextPeriodEnd(sub.plan as string);
      await admin.from("family_subscriptions").update({
        status: "active",
        current_period_end: periodEnd,
        grace_period_end: null,
      }).eq("family_id", familyId);
      await logSubEvent(admin, familyId, "charge_captured", { amountOere: chargeAmount, plan: sub.plan }, externalEventId);

      const emailCap = await getAdminEmail(admin, sub.admin_user_id as string | null);
      if (emailCap && chargeAmount > 0) {
        const tmpl = paymentReceipt({ plan: sub.plan as string | null, amountOere: chargeAmount, nextPeriodEnd: periodEnd });
        await sendEmail({ to: emailCap, ...tmpl }).catch(() => {});
      }
      break;
    }

    case "recurring.charge-failed.v1":
    case "CHARGE_FAILED": {
      const graceEnd = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      await admin.from("family_subscriptions").update({
        status: "past_due",
        grace_period_end: graceEnd,
      }).eq("family_id", familyId);
      await logSubEvent(admin, familyId, "charge_failed", { graceEnd, attempt: new Date().toISOString() }, externalEventId);

      const emailFail = await getAdminEmail(admin, sub.admin_user_id as string | null);
      if (emailFail) {
        const tmpl = chargeFailed(graceEnd);
        await sendEmail({ to: emailFail, ...tmpl }).catch(() => {});
      }
      break;
    }

    default:
      break;
  }

  return NextResponse.json({ ok: true });
}

function nextPeriodEnd(plan: string): string {
  const d = new Date();
  if (plan === "annual")        d.setFullYear(d.getFullYear() + 1);
  else if (plan === "biannual") d.setMonth(d.getMonth() + 6);
  else                          d.setMonth(d.getMonth() + 1);
  return d.toISOString();
}

function nextPeriodEndFromAmount(amountOere: number, plan: string): string {
  if (amountOere >= 39900 || plan === "annual")   return nextPeriodEnd("annual");
  if (amountOere >= 19900 || plan === "biannual") return nextPeriodEnd("biannual");
  return nextPeriodEnd("monthly");
}
