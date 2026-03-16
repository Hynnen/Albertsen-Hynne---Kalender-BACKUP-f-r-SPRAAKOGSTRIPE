// app/api/admin/create-child/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSubStatus, isPaid } from "@/lib/subscription";
import { FREEMIUM } from "@/lib/freemiumLimits";

export const runtime = "nodejs";

const USERNAME_RE = /^[a-zA-Z0-9_-]{3,30}$/;

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Finn familiemedlemskap + rolle
  const { data: membership } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (membership.role !== "admin")
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  // Freemium: maks 4 medlemmer
  const subStatus = await getSubStatus(membership.family_id);
  if (!isPaid(subStatus)) {
    const admin = createSupabaseAdminClient();
    const { count } = await admin
      .from("family_members")
      .select("user_id", { count: "exact", head: true })
      .eq("family_id", membership.family_id);
    if ((count ?? 0) >= FREEMIUM.MAX_MEMBERS) {
      return NextResponse.json(
        { error: `Freemium-planen tillater maks ${FREEMIUM.MAX_MEMBERS} familiemedlemmer. Oppgrader for å legge til flere.`, freemium: true },
        { status: 403 }
      );
    }
  }

  const body = await req.json().catch(() => null);
  const display_name = (body?.display_name ?? "").toString().trim();
  const username = (body?.username ?? "").toString().trim().toLowerCase();
  const password = (body?.password ?? "").toString();
  // calendarOption: "none" | "new" | "<existing-calendar-uuid>"
  const calendarOption = (body?.calendarOption ?? "none").toString().trim();
  const calendarName = (body?.calendarName ?? display_name).toString().trim() || display_name;

  // Validering
  if (!display_name || display_name.length > 80)
    return NextResponse.json({ error: "Ugyldig visningsnavn (maks 80 tegn)" }, { status: 400 });
  if (!USERNAME_RE.test(username))
    return NextResponse.json(
      { error: "Ugyldig brukernavn (3–30 tegn, kun bokstaver, tall, bindestrek og understrek)" },
      { status: 400 }
    );
  if (password.length < 6)
    return NextResponse.json({ error: "Passord m\u00e5 v\u00e6re minst 6 tegn" }, { status: 400 });

  const admin = createSupabaseAdminClient();

  // Sjekk at brukernavnet ikke er tatt
  const { data: existing } = await admin
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();

  if (existing) return NextResponse.json({ error: "Brukernavnet er allerede i bruk" }, { status: 409 });

  // Bygg syntetisk intern e-post
  const syntheticEmail = `${username}@familie-${membership.family_id}.intern`;

  // Opprett Supabase Auth-bruker
  const { data: authData, error: authErr } = await admin.auth.admin.createUser({
    email: syntheticEmail,
    password,
    email_confirm: true,
    user_metadata: { display_name },
  });

  if (authErr || !authData?.user)
    return NextResponse.json({ error: authErr?.message ?? "Kunne ikke opprette bruker" }, { status: 400 });

  const newUserId = authData.user.id;
  const now = new Date().toISOString();

  // Sett profil
  await admin.from("profiles").upsert({
    id: newUserId,
    display_name,
    username,
    email: syntheticEmail,
    updated_at: now,
  });

  // Legg til i familie
  const { error: memberErr } = await admin.from("family_members").insert({
    user_id: newUserId,
    family_id: membership.family_id,
    role: "child",
    created_at: now,
  });

  if (memberErr) {
    // Rollback: slett brukeren
    await admin.auth.admin.deleteUser(newUserId);
    return NextResponse.json({ error: memberErr.message }, { status: 400 });
  }

  // Håndter kalender-tilknytning
  let calendarId: string | null = null;
  if (calendarOption === "new") {
    // Opprett ny kalender med barnets navn
    const { data: newCal } = await admin
      .from("calendars")
      .insert({ family_id: membership.family_id, summary: calendarName, owner_user_id: newUserId })
      .select("id")
      .single();
    calendarId = newCal?.id ?? null;
  } else if (calendarOption !== "none" && calendarOption.length > 10) {
    // Knytt til eksisterende kalender (UUID)
    await admin
      .from("calendars")
      .update({ owner_user_id: newUserId })
      .eq("id", calendarOption)
      .eq("family_id", membership.family_id);
    calendarId = calendarOption;
  }

  return NextResponse.json({
    ok: true,
    member: {
      user_id: newUserId,
      role: "child" as const,
      created_at: now,
      email: syntheticEmail,
      display_name,
      username,
      calendar: calendarId ? { id: calendarId, summary: calendarName } : null,
    },
  });
}
