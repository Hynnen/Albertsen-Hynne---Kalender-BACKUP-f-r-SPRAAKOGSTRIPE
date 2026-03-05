import webpush from "web-push";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// Initialize VAPID once at module load — not on every request
webpush.setVapidDetails(
  process.env.VAPID_EMAIL!,
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!
);

async function sendAll(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  subs: { endpoint: string; subscription: unknown }[],
  message: string
): Promise<number> {
  const expiredEndpoints: string[] = [];

  const results = await Promise.allSettled(
    subs.map((row) =>
      webpush
        .sendNotification(row.subscription as webpush.PushSubscription, message)
        .catch((err) => {
          if (err?.statusCode === 410) expiredEndpoints.push(row.endpoint);
          throw err;
        })
    )
  );

  // Batch-delete all expired subscriptions in one query
  if (expiredEndpoints.length) {
    await admin.from("push_subscriptions").delete().in("endpoint", expiredEndpoints);
  }

  return results.filter((r) => r.status === "fulfilled").length;
}

export async function sendPushToFamily(
  familyId: string,
  payload: { title: string; body: string; url?: string },
  targetUserIds?: string[]
): Promise<number> {
  const admin = createSupabaseAdminClient();

  let query = admin
    .from("push_subscriptions")
    .select("endpoint, subscription, user_id")
    .eq("family_id", familyId);

  if (targetUserIds?.length) {
    query = query.in("user_id", targetUserIds);
  }

  const { data: subs } = await query;
  if (!subs?.length) return 0;

  return sendAll(admin, subs, JSON.stringify(payload));
}

// Send push to specific user_ids across all families (used for superadmin notifications)
export async function sendPushToUserIds(
  userIds: string[],
  payload: { title: string; body: string; url?: string }
): Promise<number> {
  if (!userIds.length) return 0;
  const admin = createSupabaseAdminClient();

  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("endpoint, subscription, user_id")
    .in("user_id", userIds);

  if (!subs?.length) return 0;

  return sendAll(admin, subs, JSON.stringify(payload));
}
