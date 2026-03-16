// app/api/superadmin/subscriptions/[familyId]/route.ts
// PATCH: gifted / freemium / revoke-gifted actions
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { stopVippsAgreement } from "@/lib/vipps";
import { logSubEvent } from "@/lib/subscriptionEvents";

export const runtime = "nodejs";

function isSuperAdmin(email: string | undefined | null): boolean {
  const sa = process.env.SUPERADMIN_EMAIL ?? "";
  return !!(sa && email === sa);
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ familyId: string }> }) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !isSuperAdmin(user.email)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { familyId } = await params;
  const body = await req.json().catch(() => ({}));
  const action = String(body?.action ?? "");

  const admin = createSupabaseAdminClient();

  // Hent eksisterende sub
  const { data: sub } = await admin
    .from("family_subscriptions")
    .select("vipps_agreement_id, status, plan")
    .eq("family_id", familyId)
    .maybeSingle();

  switch (action) {
    // ── Gi gifted-tilgang ──────────────────────────────────────────────────────
    case "gifted": {
      const expiryDate = body?.expiryDate ? String(body.expiryDate) : null;
      // Stopp evt. Vipps-avtale
      if (sub?.vipps_agreement_id) {
        await stopVippsAgreement(sub.vipps_agreement_id).catch(() => {});
      }
      await admin.from("family_subscriptions").upsert(
        {
          family_id: familyId,
          status: "gifted",
          plan: "gifted",
          vipps_agreement_id: null,
          trial_ends_at: null,
          grace_period_end: null,
          cancelled_at: null,
          cancellation_data_delete_at: null,
          current_period_end: expiryDate ?? null,
        },
        { onConflict: "family_id" }
      );
      await logSubEvent(admin, familyId, "gifted_granted", {
        by: user.email,
        expiryDate,
      });
      return NextResponse.json({ ok: true });
    }

    // ── Tilbakekall gifted → freemium ─────────────────────────────────────────
    case "revoke-gifted": {
      if (sub?.status !== "gifted") {
        return NextResponse.json({ error: "Familien har ikke gifted-status" }, { status: 400 });
      }
      const { error: revokeErr } = await admin.from("family_subscriptions").update({
        status: "freemium",
        plan: null,
        current_period_end: null,
        grace_period_end: null,
        cancelled_at: null,
        cancellation_data_delete_at: null,
      }).eq("family_id", familyId);
      if (revokeErr) return NextResponse.json({ error: revokeErr.message }, { status: 500 });
      await logSubEvent(admin, familyId, "gifted_revoked", { by: user.email });
      return NextResponse.json({ ok: true });
    }

    // ── Sett til freemium (stopp Vipps + nullstill) ───────────────────────────
    case "freemium": {
      if (sub?.vipps_agreement_id) {
        await stopVippsAgreement(sub.vipps_agreement_id).catch(() => {});
      }
      const { error: freemiumErr } = await admin.from("family_subscriptions").update({
        status: "freemium",
        plan: null,
        vipps_agreement_id: null,
        pending_vipps_agreement_id: null,
        pending_plan: null,
        trial_ends_at: null,
        current_period_end: null,
        grace_period_end: null,
        cancelled_at: null,
        cancellation_data_delete_at: null,
      }).eq("family_id", familyId);
      if (freemiumErr) return NextResponse.json({ error: freemiumErr.message }, { status: 500 });
      await logSubEvent(admin, familyId, "set_freemium", { by: user.email });
      return NextResponse.json({ ok: true });
    }

    default:
      return NextResponse.json({ error: "Ukjent action" }, { status: 400 });
  }
}
