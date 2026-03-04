import webpush from "web-push";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

function initVapid() {
  webpush.setVapidDetails(
    process.env.VAPID_EMAIL!,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );
}

export async function sendPushToFamily(
  familyId: string,
  payload: { title: string; body: string; url?: string },
  targetUserIds?: string[]
): Promise<number> {
  initVapid();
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

  const message = JSON.stringify(payload);
  const results = await Promise.allSettled(
    subs.map((row) =>
      webpush
        .sendNotification(row.subscription as webpush.PushSubscription, message)
        .catch(async (err) => {
          // Remove expired/invalid subscriptions (HTTP 410 Gone)
          if (err?.statusCode === 410) {
            await admin.from("push_subscriptions").delete().eq("endpoint", row.endpoint);
          }
          throw err;
        })
    )
  );

  return results.filter((r) => r.status === "fulfilled").length;
}

// Send push to specific user_ids across all families (used for superadmin notifications)
export async function sendPushToUserIds(
  userIds: string[],
  payload: { title: string; body: string; url?: string }
): Promise<number> {
  if (!userIds.length) return 0;
  initVapid();
  const admin = createSupabaseAdminClient();

  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("endpoint, subscription, user_id")
    .in("user_id", userIds);

  if (!subs?.length) return 0;

  const message = JSON.stringify(payload);
  const results = await Promise.allSettled(
    subs.map((row) =>
      webpush
        .sendNotification(row.subscription as webpush.PushSubscription, message)
        .catch(async (err) => {
          if (err?.statusCode === 410) {
            await admin.from("push_subscriptions").delete().eq("endpoint", row.endpoint);
          }
          throw err;
        })
    )
  );

  return results.filter((r) => r.status === "fulfilled").length;
}
