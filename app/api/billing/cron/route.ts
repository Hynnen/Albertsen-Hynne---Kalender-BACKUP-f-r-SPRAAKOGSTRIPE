// app/api/billing/cron/route.ts
// Kjøres daglig av Vercel Cron (kl. 03:00).
// 1. Sender tidsbestemte varsler (prøveperiode, slettingsadvarsel)
// 2. Sletter familiedata 90 dager etter kansellering
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { deleteFamilyData } from "@/lib/deleteFamilyData";
import { sendEmail } from "@/lib/email";
import {
  trialEnding7d,
  trialEnding3d,
  dataDeleteWarning,
} from "@/lib/emailTemplates";
import { logSubEvent } from "@/lib/subscriptionEvents";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  const now = new Date();
  const nowIso = now.toISOString();

  async function getAdminEmail(adminUserId: string | null): Promise<string | null> {
    if (!adminUserId) return null;
    const { data } = await admin.auth.admin.getUserById(adminUserId);
    return data?.user?.email ?? null;
  }

  function daysFromNow(days: number): { from: string; to: string } {
    const from = new Date(now);
    from.setDate(from.getDate() + days);
    from.setHours(0, 0, 0, 0);
    const to = new Date(from);
    to.setHours(23, 59, 59, 999);
    return { from: from.toISOString(), to: to.toISOString() };
  }

  const stats = { trialing7d: 0, trialing3d: 0, deleteWarning14d: 0, deleted: 0, errors: 0 };

  // ── 0. Grace period utløpt → sett expired ───────────────────────────────────
  {
    const { data: rows } = await admin
      .from("family_subscriptions")
      .select("family_id, admin_user_id")
      .eq("status", "past_due")
      .not("grace_period_end", "is", null)
      .lte("grace_period_end", nowIso);

    for (const row of rows ?? []) {
      try {
        await admin.from("family_subscriptions")
          .update({ status: "expired" })
          .eq("family_id", row.family_id);
        await logSubEvent(admin, row.family_id as string, "grace_period_expired", {});
      } catch (err) {
        console.error("[cron] grace expiry error:", err);
        stats.errors++;
      }
    }
  }

  // ── 1. Prøveperiode utløper om 7 dager ──────────────────────────────────────
  {
    const { from, to } = daysFromNow(7);
    const { data: rows } = await admin
      .from("family_subscriptions")
      .select("family_id, admin_user_id, trial_ends_at")
      .eq("status", "trialing")
      .eq("notif_trial_7d_sent", false)
      .gte("trial_ends_at", from)
      .lte("trial_ends_at", to);

    for (const row of rows ?? []) {
      try {
        const email = await getAdminEmail(row.admin_user_id as string | null);
        if (email) {
          const tmpl = trialEnding7d(row.trial_ends_at as string);
          await sendEmail({ to: email, ...tmpl });
        }
        await admin.from("family_subscriptions")
          .update({ notif_trial_7d_sent: true })
          .eq("family_id", row.family_id);
        stats.trialing7d++;
      } catch (err) {
        console.error("[cron] trial 7d error:", err);
        stats.errors++;
      }
    }
  }

  // ── 2. Prøveperiode utløper om 3 dager ──────────────────────────────────────
  {
    const { from, to } = daysFromNow(3);
    const { data: rows } = await admin
      .from("family_subscriptions")
      .select("family_id, admin_user_id, trial_ends_at")
      .eq("status", "trialing")
      .eq("notif_trial_3d_sent", false)
      .gte("trial_ends_at", from)
      .lte("trial_ends_at", to);

    for (const row of rows ?? []) {
      try {
        const email = await getAdminEmail(row.admin_user_id as string | null);
        if (email) {
          const tmpl = trialEnding3d(row.trial_ends_at as string);
          await sendEmail({ to: email, ...tmpl });
        }
        await admin.from("family_subscriptions")
          .update({ notif_trial_3d_sent: true })
          .eq("family_id", row.family_id);
        stats.trialing3d++;
      } catch (err) {
        console.error("[cron] trial 3d error:", err);
        stats.errors++;
      }
    }
  }

  // ── 3. Slettingsadvarsel 14 dager før ───────────────────────────────────────
  {
    const { from, to } = daysFromNow(14);
    const { data: rows } = await admin
      .from("family_subscriptions")
      .select("family_id, admin_user_id, cancellation_data_delete_at")
      .eq("notif_delete_14d_sent", false)
      .not("cancellation_data_delete_at", "is", null)
      .gte("cancellation_data_delete_at", from)
      .lte("cancellation_data_delete_at", to);

    for (const row of rows ?? []) {
      try {
        const email = await getAdminEmail(row.admin_user_id as string | null);
        if (email) {
          const tmpl = dataDeleteWarning(row.cancellation_data_delete_at as string);
          await sendEmail({ to: email, ...tmpl });
        }
        await admin.from("family_subscriptions")
          .update({ notif_delete_14d_sent: true })
          .eq("family_id", row.family_id);
        stats.deleteWarning14d++;
      } catch (err) {
        console.error("[cron] delete warning 14d error:", err);
        stats.errors++;
      }
    }
  }

  // ── 4. GDPR: slett familier der frist er passert ─────────────────────────────
  {
    const { data: rows } = await admin
      .from("family_subscriptions")
      .select("family_id, admin_user_id, cancellation_data_delete_at")
      .lte("cancellation_data_delete_at", nowIso)
      .not("cancellation_data_delete_at", "is", null);

    for (const row of rows ?? []) {
      const familyId = row.family_id as string;
      try {
        const email = await getAdminEmail(row.admin_user_id as string | null);
        await deleteFamilyData(admin, familyId);
        if (email) {
          const deleteDate = new Date(row.cancellation_data_delete_at as string)
            .toLocaleDateString("nb-NO", { day: "numeric", month: "long", year: "numeric" });
          await sendEmail({
            to: email,
            subject: "Familio: Familiedata er slettet",
            html: `<!DOCTYPE html><html lang="no"><body style="font-family:system-ui,sans-serif;max-width:520px;margin:32px auto;padding:24px;color:#1a1a1a">
              <h2>Familiedata slettet</h2>
              <p style="color:#555;line-height:1.7">All familiedata er permanent slettet per <strong>${deleteDate}</strong> i henhold til våre retningslinjer.</p>
              <p style="color:#555;line-height:1.7">Ønsker du å starte på nytt? <a href="https://familio.no/signup" style="color:#52b375">Registrer deg her</a>.</p>
              <p style="font-size:12px;color:#9ca3af;margin-top:24px">Familio · familio.no</p>
            </body></html>`,
          }).catch(() => {});
        }
        stats.deleted++;
      } catch (err) {
        console.error(`[cron] Failed to delete family ${familyId}:`, err);
        stats.errors++;
      }
    }
  }

  return NextResponse.json({ ok: true, stats });
}
