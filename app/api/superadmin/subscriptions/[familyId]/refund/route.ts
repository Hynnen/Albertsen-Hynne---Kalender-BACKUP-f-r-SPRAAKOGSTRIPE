// app/api/superadmin/subscriptions/[familyId]/refund/route.ts
// GET:  list charges for the family's Vipps agreement
// POST: refund a specific charge (or mark as manually handled)
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAgreementCharges, refundCharge } from "@/lib/vipps";
import { logSubEvent } from "@/lib/subscriptionEvents";

export const runtime = "nodejs";

function isSuperAdmin(email: string | undefined | null): boolean {
  const sa = process.env.SUPERADMIN_EMAIL ?? "";
  return !!(sa && email === sa);
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ familyId: string }> }) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !isSuperAdmin(user.email)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { familyId } = await params;
  const admin = createSupabaseAdminClient();

  const { data: sub } = await admin
    .from("family_subscriptions")
    .select("vipps_agreement_id")
    .eq("family_id", familyId)
    .maybeSingle();

  if (!sub?.vipps_agreement_id) {
    return NextResponse.json({ error: "Ingen Vipps-avtale for denne familien" }, { status: 404 });
  }

  try {
    const charges = await getAgreementCharges(sub.vipps_agreement_id as string);
    return NextResponse.json({ charges });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 502 });
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ familyId: string }> }) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !isSuperAdmin(user.email)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { familyId } = await params;
  const body = await req.json().catch(() => ({}));
  const chargeId     = String(body?.chargeId ?? "").trim();
  const amountOere   = Number(body?.amountOere ?? 0);
  const description  = String(body?.description ?? "Refusjon fra Familio").trim();
  const manual       = body?.manual === true; // marker som manuelt håndtert uten Vipps-kall

  if (!chargeId) return NextResponse.json({ error: "Mangler chargeId" }, { status: 400 });
  if (!manual && amountOere <= 0) return NextResponse.json({ error: "Mangler gyldig beløp" }, { status: 400 });

  const admin = createSupabaseAdminClient();

  const { data: sub } = await admin
    .from("family_subscriptions")
    .select("vipps_agreement_id")
    .eq("family_id", familyId)
    .maybeSingle();

  if (!sub?.vipps_agreement_id) {
    return NextResponse.json({ error: "Ingen Vipps-avtale for denne familien" }, { status: 404 });
  }

  if (manual) {
    await logSubEvent(admin, familyId, "refund_manual", {
      by: user.email,
      chargeId,
      description,
    });
    return NextResponse.json({ ok: true, manual: true });
  }

  try {
    await refundCharge(sub.vipps_agreement_id as string, chargeId, amountOere, description);
    await logSubEvent(admin, familyId, "refund_vipps", {
      by: user.email,
      chargeId,
      amountOere,
      description,
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 502 });
  }
}
