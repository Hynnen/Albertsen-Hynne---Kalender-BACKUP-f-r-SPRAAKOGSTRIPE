// app/api/superadmin/subscriptions/route.ts
// GET: oversikt over alle familier + abonnementer + statistikk
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { effectiveStatus } from "@/lib/subscription";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isSuperAdmin(email: string | undefined | null): boolean {
  const sa = process.env.SUPERADMIN_EMAIL ?? "";
  return !!(sa && email === sa);
}

const MRR_OERE: Record<string, number> = {
  monthly:  3900,
  biannual: Math.round(19900 / 6),
  annual:   Math.round(39900 / 12),
  gifted:   0,
};

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !isSuperAdmin(user.email)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const admin = createSupabaseAdminClient();

  // Hent alle abonnementsinformasjon
  const { data: subs } = await admin
    .from("family_subscriptions")
    .select("family_id, status, plan, trial_ends_at, current_period_end, grace_period_end, cancelled_at, admin_user_id, vipps_agreement_id, cancellation_data_delete_at")
    .order("family_id");

  // Hent alle familier
  const { data: families } = await admin
    .from("families")
    .select("id, name");

  const familyNames: Record<string, string> = {};
  for (const f of families ?? []) familyNames[f.id as string] = f.name as string;

  // Hent alle brukere én gang
  const { data: authList } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const emailById: Record<string, string> = {};
  for (const u of authList?.users ?? []) emailById[u.id] = u.email ?? "";

  // Hent alle familier uten subscription-rad (freemium uten rad)
  const subsMap = new Map((subs ?? []).map((s) => [s.family_id as string, s]));
  const allFamilyIds = (families ?? []).map((f) => f.id as string);

  const rows = allFamilyIds.map((fid) => {
    const sub = subsMap.get(fid);
    const eff = effectiveStatus(sub ?? null);
    return {
      familyId: fid,
      familyName: familyNames[fid] ?? fid,
      status: eff,
      plan: (sub?.plan ?? null) as string | null,
      trialEndsAt: (sub?.trial_ends_at ?? null) as string | null,
      currentPeriodEnd: (sub?.current_period_end ?? null) as string | null,
      gracePeriodEnd: (sub?.grace_period_end ?? null) as string | null,
      cancelledAt: (sub?.cancelled_at ?? null) as string | null,
      dataDeleteAt: (sub?.cancellation_data_delete_at ?? null) as string | null,
      adminUserId: (sub?.admin_user_id ?? null) as string | null,
      adminEmail: sub?.admin_user_id ? (emailById[sub.admin_user_id as string] ?? null) : null,
      vippsAgreementId: (sub?.vipps_agreement_id ?? null) as string | null,
    };
  });

  // Statistikk
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const statusCounts: Record<string, number> = {};
  let mrr = 0;
  let churn30d = 0;

  for (const r of rows) {
    statusCounts[r.status] = (statusCounts[r.status] ?? 0) + 1;
    if (r.status === "active" || r.status === "trialing") {
      mrr += MRR_OERE[r.plan ?? "monthly"] ?? 0;
    }
    const sub = subsMap.get(r.familyId);
    if (sub?.cancelled_at && sub.cancelled_at > thirtyDaysAgo) churn30d++;
  }

  return NextResponse.json({
    stats: {
      active:    statusCounts["active"]    ?? 0,
      trialing:  statusCounts["trialing"]  ?? 0,
      past_due:  statusCounts["past_due"]  ?? 0,
      freemium:  statusCounts["freemium"]  ?? 0,
      cancelled: statusCounts["cancelled"] ?? 0,
      expired:   statusCounts["expired"]   ?? 0,
      gifted:    statusCounts["gifted"]    ?? 0,
      mrrOere: mrr,
      churn30d,
    },
    families: rows,
  });
}
