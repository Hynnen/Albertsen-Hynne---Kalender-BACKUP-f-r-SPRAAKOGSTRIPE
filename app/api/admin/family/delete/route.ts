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

  // Hent alle brukere i familien
  const { data: allMembers } = await adminClient
    .from("family_members")
    .select("user_id")
    .eq("family_id", familyId);

  const memberIds = (allMembers ?? []).map((m) => m.user_id);

  // Hent alle kalendere i familien
  const { data: allCalendars } = await adminClient
    .from("calendars")
    .select("id")
    .eq("family_id", familyId);

  const calendarIds = (allCalendars ?? []).map((c) => c.id);

  // Slett i riktig rekkefølge (barn før foreldre)

  // Hendelser i alle familiekalendrene
  if (calendarIds.length) {
    await adminClient.from("events").delete().in("calendar_id", calendarIds);
  }

  // Alle kalendere
  await adminClient.from("calendars").delete().eq("family_id", familyId);

  // Handleliste — slett alle varer direkte på family_id (inkl. varer uten kategori)
  await adminClient.from("shopping_items").delete().eq("family_id", familyId);
  await adminClient.from("shopping_categories").delete().eq("family_id", familyId);

  // Invitasjoner
  await adminClient.from("family_invites").delete().eq("family_id", familyId);

  // Fjern alle familiemedlemmer
  await adminClient.from("family_members").delete().eq("family_id", familyId);

  // Slett selve familien
  await adminClient.from("families").delete().eq("id", familyId);

  // Slett barnekonto-brukere parallelt
  const { data: authList } = await adminClient.auth.admin.listUsers({ perPage: 1000 });
  const childUserIds = (authList?.users ?? [])
    .filter((u) => memberIds.includes(u.id) && u.email?.endsWith(".intern"))
    .map((u) => u.id);
  await Promise.all(childUserIds.map((uid) => adminClient.auth.admin.deleteUser(uid)));

  return NextResponse.json({ ok: true });
}
