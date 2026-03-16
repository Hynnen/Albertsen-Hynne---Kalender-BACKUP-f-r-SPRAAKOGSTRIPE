// app/api/billing/cancel/route.ts
// Admin-only: cancel (stop) the family's Vipps agreement.
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { stopVippsAgreement, getVippsAgreement } from "@/lib/vipps";
import { sendEmail } from "@/lib/email";
import { cancellationConfirmed } from "@/lib/emailTemplates";

export const runtime = "nodejs";

export async function POST() {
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
  if (me.role !== "admin") return NextResponse.json({ error: "Kun administrator kan avslutte abonnement" }, { status: 403 });

  const admin = createSupabaseAdminClient();
  const { data: sub } = await admin
    .from("family_subscriptions")
    .select("vipps_agreement_id, status, current_period_end, plan")
    .eq("family_id", me.family_id)
    .maybeSingle();

  if (!sub?.vipps_agreement_id) {
    return NextResponse.json({ error: "Ingen aktiv Vipps-avtale funnet" }, { status: 400 });
  }

  if (sub.status === "cancelled" || sub.status === "freemium") {
    return NextResponse.json({ error: "Abonnementet er allerede avsluttet" }, { status: 400 });
  }

  try {
    await stopVippsAgreement(sub.vipps_agreement_id);
  } catch {
    // Avtalen kan allerede være stoppet (f.eks. avsluttet via Vipps-appen).
    // Sjekk den faktiske statusen hos Vipps før vi gir opp.
    try {
      const vippsAgreement = await getVippsAgreement(sub.vipps_agreement_id);
      if (vippsAgreement.status !== "STOPPED" && vippsAgreement.status !== "EXPIRED") {
        return NextResponse.json({ error: "Klarte ikke å avslutte avtalen i Vipps. Prøv igjen." }, { status: 502 });
      }
      // Allerede stoppet — fortsett og oppdater DB
    } catch {
      return NextResponse.json({ error: "Klarte ikke å avslutte avtalen i Vipps. Prøv igjen." }, { status: 502 });
    }
  }

  // Mark as cancelled in DB — keep current_period_end for access until end of period
  const dataDeleteAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
  await admin.from("family_subscriptions").update({
    status: "cancelled",
    cancelled_at: new Date().toISOString(),
    cancellation_data_delete_at: dataDeleteAt,
  }).eq("family_id", me.family_id);

  // E-post: kansellering bekreftet
  const { data: authUser } = await admin.auth.admin.getUserById(user.id);
  const adminEmail = authUser?.user?.email ?? null;
  if (adminEmail) {
    const tmpl = cancellationConfirmed({
      currentPeriodEnd: sub.current_period_end as string | null,
      dataDeleteAt,
    });
    await sendEmail({ to: adminEmail, ...tmpl }).catch(() => {});
  }

  return NextResponse.json({ ok: true });
}
