// app/api/dinner/to-calendar/route.ts
// Sjekker om "Middag"-kalender finnes for familien,
// oppretter den om nødvendig, og lager et kalender-event.
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { statusFromSupabaseError, normalizeSupabaseMessage } from "@/lib/supabaseError";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: mem } = await supabase
    .from("family_members")
    .select("family_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!mem) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const familyId = mem.family_id as string;

  const body = await req.json().catch(() => null);
  const planId = body?.planId as string | undefined;
  if (!planId) return NextResponse.json({ error: "Mangler planId" }, { status: 400 });

  // Hent middagsplanen
  const { data: plan, error: planErr } = await supabase
    .from("dinner_plans")
    .select("id, date, title, notes, added_to_calendar, calendar_event_id")
    .eq("id", planId)
    .eq("family_id", familyId)
    .maybeSingle();

  if (planErr || !plan) return NextResponse.json({ error: "Middagsplan ikke funnet" }, { status: 404 });

  const admin = createSupabaseAdminClient();

  // Finn eller opprett "Middag"-kalender
  const { data: existingCal } = await admin
    .from("calendars")
    .select("id")
    .eq("family_id", familyId)
    .ilike("summary", "Middag")
    .limit(1)
    .maybeSingle();

  let calendarId: string;

  if (existingCal) {
    calendarId = existingCal.id;
  } else {
    // Finn høyeste sort_order for å legge "Middag" bakerst
    const { data: lastCal } = await admin
      .from("calendars")
      .select("sort_order")
      .eq("family_id", familyId)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextOrder = ((lastCal?.sort_order ?? 0) as number) + 10;

    const { data: newCal, error: calErr } = await admin
      .from("calendars")
      .insert({
        family_id: familyId,
        summary: "Middag",
        background_color: "#b45309",
        sort_order: nextOrder,
      })
      .select("id")
      .single();

    if (calErr || !newCal) {
      return NextResponse.json({ error: "Kunne ikke opprette Middag-kalender" }, { status: 500 });
    }
    calendarId = newCal.id;
  }

  // Bygg start/slutt for heldagsevent (standard konvensjon: end = start av neste dag, eksklusiv)
  const dateStr = plan.date as string; // YYYY-MM-DD
  const [dy, dm, dd] = dateStr.split("-").map(Number);
  const nextDay = new Date(Date.UTC(dy, dm - 1, dd + 1));
  const nextDateStr = nextDay.toISOString().slice(0, 10);
  const startISO = `${dateStr}T00:00:00+01:00`;
  const endISO = `${nextDateStr}T00:00:00+01:00`;

  // Opprett kalender-event via events-tabellen
  const { data: event, error: evErr } = await admin
    .from("events")
    .insert({
      family_id: familyId,
      calendar_id: calendarId,
      title: plan.title,
      description: (plan.notes ?? "") as string,
      starts_at: startISO,
      ends_at: endISO,
      all_day: true,
      created_by: user.id,
    })
    .select("id")
    .single();

  if (evErr || !event) {
    return NextResponse.json({ error: normalizeSupabaseMessage(evErr ?? {}) }, { status: statusFromSupabaseError(evErr ?? {}) });
  }

  // Marker planen som lagt til i kalender
  await supabase
    .from("dinner_plans")
    .update({ added_to_calendar: true, calendar_event_id: event.id })
    .eq("id", planId);

  return NextResponse.json({ ok: true, calendarId, eventId: event.id });
}
