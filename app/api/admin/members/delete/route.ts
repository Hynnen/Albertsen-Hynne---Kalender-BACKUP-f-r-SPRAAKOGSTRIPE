// app/api/admin/members/delete/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const targetUserId = String(body.userId ?? "");
  const deleteCalendar = Boolean(body.deleteCalendar ?? false);

  if (!targetUserId) return NextResponse.json({ error: "Missing userId" }, { status: 400 });

  // Verifiser at innlogget bruker er admin i familien
  const { data: me } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!me) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (me.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  // Kan ikke slette seg selv
  if (targetUserId === user.id) {
    return NextResponse.json({ error: "Kan ikke fjerne deg selv" }, { status: 400 });
  }

  // Verifiser at målet er i samme familie
  const { data: targetMembership } = await supabase
    .from("family_members")
    .select("family_id")
    .eq("user_id", targetUserId)
    .eq("family_id", me.family_id)
    .maybeSingle();

  if (!targetMembership) return NextResponse.json({ error: "Bruker ikke funnet i familien" }, { status: 404 });

  const adminClient = createSupabaseAdminClient();

  // Finn brukerens e-post for å sjekke om det er en barnekonto (.intern)
  const { data: authUser } = await adminClient.auth.admin.getUserById(targetUserId);
  const isChildAccount = authUser?.user?.email?.endsWith(".intern") ?? false;

  // Slett kalender hvis valgt
  if (deleteCalendar) {
    const { data: cal } = await adminClient
      .from("calendars")
      .select("id")
      .eq("family_id", me.family_id)
      .eq("owner_user_id", targetUserId)
      .maybeSingle();

    if (cal?.id) {
      // Slett hendelser i kalenderen
      await adminClient.from("events").delete().eq("calendar_id", cal.id);
      // Slett kalenderen
      await adminClient.from("calendars").delete().eq("id", cal.id);
    }
  } else {
    // Fjern eier-kobling fra kalender (behold kalenderen uten eier)
    await adminClient
      .from("calendars")
      .update({ owner_user_id: null })
      .eq("family_id", me.family_id)
      .eq("owner_user_id", targetUserId);
  }

  // Fjern fra familie
  const { error: removeErr } = await adminClient
    .from("family_members")
    .delete()
    .eq("user_id", targetUserId)
    .eq("family_id", me.family_id);

  if (removeErr) return NextResponse.json({ error: removeErr.message }, { status: 400 });

  // Slett auth-bruker hvis det er barnekonto
  if (isChildAccount) {
    await adminClient.auth.admin.deleteUser(targetUserId);
  }

  return NextResponse.json({ ok: true });
}
