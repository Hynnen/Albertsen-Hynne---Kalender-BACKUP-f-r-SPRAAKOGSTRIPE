// app/api/admin/family/delete/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const confirmName = String(body.confirmName ?? "").trim();

  // Verifiser admin-rolle
  const { data: me } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!me) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (me.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const familyId = me.family_id;
  const adminClient = createSupabaseAdminClient();

  // Hent familienavn for bekreftelse — bruk admin-klient (omgår RLS på families)
  const { data: family } = await adminClient
    .from("families")
    .select("name")
    .eq("id", familyId)
    .maybeSingle();

  const familyName = family?.name ?? "";
  if (confirmName.toLowerCase() !== familyName.toLowerCase()) {
    return NextResponse.json({ error: "Familienavn stemmer ikke" }, { status: 400 });
  }

  // Hent alle brukere og kalendere i familien parallelt
  const [{ data: allMembers }, { data: allCalendars }] = await Promise.all([
    adminClient.from("family_members").select("user_id").eq("family_id", familyId),
    adminClient.from("calendars").select("id").eq("family_id", familyId),
  ]);

  const memberIds = (allMembers ?? []).map((m) => m.user_id);
  const calendarIds = (allCalendars ?? []).map((c) => c.id);

  // Slett i riktig rekkefølge (barn før foreldre)

  // Kalenderpreferanser og hendelser
  if (calendarIds.length) {
    await adminClient.from("calendar_user_prefs").delete().in("calendar_id", calendarIds);
    await adminClient.from("events").delete().in("calendar_id", calendarIds);
  }
  await adminClient.from("calendars").delete().eq("family_id", familyId);

  // Handleliste
  await adminClient.from("shopping_items").delete().eq("family_id", familyId);
  await adminClient.from("shopping_categories").delete().eq("family_id", familyId);

  // Ukepenger og oppgaver
  await adminClient.from("pocket_money_payments").delete().eq("family_id", familyId);
  await adminClient.from("chore_assignments").delete().eq("family_id", familyId);
  await adminClient.from("chore_proposals").delete().eq("family_id", familyId);
  await adminClient.from("chore_templates").delete().eq("family_id", familyId);
  await adminClient.from("chore_settings").delete().eq("family_id", familyId);

  // Middag
  await adminClient.from("dinner_plans").delete().eq("family_id", familyId);
  await adminClient.from("dinner_recipes").delete().eq("family_id", familyId);

  // Matlager (pantry_items cascade fra pantry_locations)
  await adminClient.from("pantry_locations").delete().eq("family_id", familyId);

  // Push-abonnementer
  await adminClient.from("push_subscriptions").delete().eq("family_id", familyId);

  // Invitasjoner
  await adminClient.from("family_invites").delete().eq("family_id", familyId);

  // Fjern alle familiemedlemmer og familien
  await adminClient.from("family_members").delete().eq("family_id", familyId);
  await adminClient.from("families").delete().eq("id", familyId);

  // Finn barnekonto-brukere (auth-brukere med .intern-epost)
  const { data: authList } = await adminClient.auth.admin.listUsers({ perPage: 1000 });
  const childUsers = (authList?.users ?? []).filter(
    (u) => memberIds.includes(u.id) && u.email?.endsWith(".intern")
  );
  const childUserIds = childUsers.map((u) => u.id);

  // Slett profiler og ui-prefs for barn (disse har ingen auth-konto lenger)
  if (childUserIds.length) {
    await Promise.all([
      adminClient.from("profiles").delete().in("id", childUserIds),
      adminClient.from("user_ui_prefs").delete().in("user_id", childUserIds),
    ]);
  }

  // Slett auth-brukere for barn parallelt
  await Promise.all(childUserIds.map((uid) => adminClient.auth.admin.deleteUser(uid)));

  return NextResponse.json({ ok: true });
}
