// lib/deleteFamilyData.ts
// Delt logikk for å slette all familiedata. Brukes av:
// - /api/admin/family/delete (manuell sletting av admin)
// - /api/billing/cron (GDPR auto-sletting 90 dager etter kansellering)

import type { SupabaseClient } from "@supabase/supabase-js";

export async function deleteFamilyData(
  admin: SupabaseClient,
  familyId: string
): Promise<void> {
  const [{ data: allMembers }, { data: allCalendars }] = await Promise.all([
    admin.from("family_members").select("user_id").eq("family_id", familyId),
    admin.from("calendars").select("id").eq("family_id", familyId),
  ]);

  const memberIds = (allMembers ?? []).map((m: { user_id: string }) => m.user_id);
  const calendarIds = (allCalendars ?? []).map((c: { id: string }) => c.id);

  if (calendarIds.length) {
    await admin.from("calendar_user_prefs").delete().in("calendar_id", calendarIds);
    await admin.from("events").delete().in("calendar_id", calendarIds);
  }
  await admin.from("calendars").delete().eq("family_id", familyId);
  await admin.from("shopping_items").delete().eq("family_id", familyId);
  await admin.from("shopping_categories").delete().eq("family_id", familyId);
  await admin.from("pocket_money_payments").delete().eq("family_id", familyId);
  await admin.from("chore_assignments").delete().eq("family_id", familyId);
  await admin.from("chore_proposals").delete().eq("family_id", familyId);
  await admin.from("chore_templates").delete().eq("family_id", familyId);
  await admin.from("chore_settings").delete().eq("family_id", familyId);
  await admin.from("dinner_plans").delete().eq("family_id", familyId);
  await admin.from("dinner_recipes").delete().eq("family_id", familyId);
  await admin.from("pantry_locations").delete().eq("family_id", familyId);
  await admin.from("push_subscriptions").delete().eq("family_id", familyId);
  await admin.from("family_invites").delete().eq("family_id", familyId);
  await admin.from("family_subscriptions").delete().eq("family_id", familyId);
  await admin.from("family_members").delete().eq("family_id", familyId);
  await admin.from("families").delete().eq("id", familyId);

  // Finn og slett barnekonto-brukere (auth-brukere med .intern-epost)
  const { data: authList } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const childUsers = (authList?.users ?? []).filter(
    (u: { id: string; email?: string }) =>
      memberIds.includes(u.id) && u.email?.endsWith(".intern")
  );
  const childUserIds = childUsers.map((u: { id: string }) => u.id);

  if (childUserIds.length) {
    await Promise.all([
      admin.from("profiles").delete().in("id", childUserIds),
      admin.from("user_ui_prefs").delete().in("user_id", childUserIds),
    ]);
    await Promise.all(childUserIds.map((uid: string) => admin.auth.admin.deleteUser(uid)));
  }
}
