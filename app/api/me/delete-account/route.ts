// app/api/me/delete-account/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createSupabaseAdminClient();

  // Hent familiemedlemskap
  const { data: membership } = await admin
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (membership) {
    const familyId = membership.family_id;

    // Tell alle medlemmer i familien
    const { data: allMembers } = await admin
      .from("family_members")
      .select("user_id, role")
      .eq("family_id", familyId);

    const members = allMembers ?? [];
    const otherMembers = members.filter((m) => m.user_id !== user.id);

    // Hvis admin: sjekk at det finnes en annen admin hvis det er andre medlemmer igjen
    if (membership.role === "admin" && otherMembers.length > 0) {
      const otherAdmins = otherMembers.filter((m) => m.role === "admin");
      if (otherAdmins.length === 0) {
        return NextResponse.json(
          { error: "Du er eneste admin. Gi adminrolle til et annet medlem først, eller slett familien fra admin-panelet." },
          { status: 403 }
        );
      }
    }

    if (otherMembers.length === 0) {
      // Siste medlem — slett hele familien og alt innhold

      const { data: allCalendars } = await admin
        .from("calendars")
        .select("id")
        .eq("family_id", familyId);
      const calendarIds = (allCalendars ?? []).map((c) => c.id);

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
      await admin.from("family_members").delete().eq("family_id", familyId);
      await admin.from("families").delete().eq("id", familyId);
    } else {
      // Andre medlemmer finnes — fjern bare denne brukeren fra familien

      // Fjern eierskap fra personlig kalender (behold kalenderen for familien)
      await admin
        .from("calendars")
        .update({ owner_user_id: null })
        .eq("family_id", familyId)
        .eq("owner_user_id", user.id);

      await admin.from("family_members").delete().eq("user_id", user.id).eq("family_id", familyId);
    }
  }

  // Slett personlige data (gjelder uansett om man hadde familie eller ikke)
  await Promise.all([
    admin.from("profiles").delete().eq("id", user.id),
    admin.from("user_ui_prefs").delete().eq("user_id", user.id),
    admin.from("push_subscriptions").delete().eq("user_id", user.id),
  ]);

  // Slett auth-brukeren
  await admin.auth.admin.deleteUser(user.id);

  return NextResponse.json({ ok: true });
}
