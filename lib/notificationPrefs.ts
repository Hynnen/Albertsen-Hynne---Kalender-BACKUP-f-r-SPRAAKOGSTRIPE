import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type NotifPrefs = {
  feedback_received?: boolean;
  task_assigned?: boolean;
  payment_received?: boolean;
  task_completed?: boolean;
  task_needs_verification?: boolean;
  task_proposed?: boolean;
  proposal_reviewed?: boolean;
  pantry_expiry?: boolean;
  calendar_event?: boolean;
  child_calendar_event?: boolean;
};

export type NotifPrefKey = keyof NotifPrefs;

// Returns subset of userIds where the given pref is enabled (defaults to true if not set)
export async function filterByPref(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  userIds: string[],
  prefKey: NotifPrefKey
): Promise<string[]> {
  if (!userIds.length) return [];

  const { data } = await admin
    .from("user_ui_prefs")
    .select("user_id, notification_prefs")
    .in("user_id", userIds);

  const prefsMap = new Map<string, NotifPrefs>();
  for (const row of data ?? []) {
    prefsMap.set(row.user_id, (row.notification_prefs as NotifPrefs) ?? {});
  }

  return userIds.filter((uid) => {
    const prefs = prefsMap.get(uid) ?? {};
    return prefs[prefKey] !== false; // enabled by default unless explicitly false
  });
}

// Returns all parent/admin user_ids in a family
export async function getParentAdminUserIds(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  familyId: string
): Promise<string[]> {
  const { data } = await admin
    .from("family_members")
    .select("user_id")
    .eq("family_id", familyId)
    .in("role", ["admin", "parent"]);

  return (data ?? []).map((m) => m.user_id);
}
