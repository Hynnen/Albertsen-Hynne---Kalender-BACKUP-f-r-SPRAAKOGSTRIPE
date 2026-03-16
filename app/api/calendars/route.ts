// app/api/calendars/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSubStatus, isPaid } from "@/lib/subscription";

export const runtime = "nodejs";

export async function GET() {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Oppdater last_seen_at (maks hvert 5. minutt, fire-and-forget)
  const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  supabase
    .from("profiles")
    .update({ last_seen_at: new Date().toISOString() })
    .eq("id", user.id)
    .or(`last_seen_at.is.null,last_seen_at.lt.${fiveMinutesAgo}`)
    .then(() => {});

  // Finn family_id fra membership (første familie foreløpig)
  const { data: memberships, error: mErr } = await supabase
    .from("family_members")
    .select("family_id")
    .eq("user_id", user.id)
    .limit(1);

  if (mErr) return NextResponse.json({ error: mErr.message }, { status: 400 });

  const familyId = memberships?.[0]?.family_id;
  if (!familyId) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  // 1) Hent kalendere (defaults)
  const { data: cals, error: cErr } = await supabase
    .from("calendars")
    .select("id, summary, is_primary, background_color, sort_order, family_id, owner_user_id")
    .eq("family_id", familyId);

  if (cErr) return NextResponse.json({ error: cErr.message }, { status: 400 });

  const calendarIds = (cals ?? []).map((c) => c.id);

  // 2) Hent brukerpreferanser (overrides)
  const { data: prefs, error: pErr } =
    calendarIds.length > 0
      ? await supabase
          .from("calendar_user_prefs")
          .select("calendar_id, sort_order, color")
          .eq("user_id", user.id)
          .in("calendar_id", calendarIds)
      : { data: [], error: null };

  if (pErr) return NextResponse.json({ error: pErr.message }, { status: 400 });

  const prefMap = new Map((prefs ?? []).map((p) => [p.calendar_id, p]));
  const fallbackColor = "#9ea89f";

  // Brukeren har egne sorteringspreferanser hvis minst én kalender har sort_order satt
  const hasUserSortPrefs = (prefs ?? []).some((p) => p.sort_order != null);

  // 3) Merge til effective verdier, returner samme shape UI forventer
  const merged = (cals ?? []).map((c) => {
    const p = prefMap.get(c.id);

    const effectiveSort =
      (p?.sort_order ?? c.sort_order ?? 0) as number;

    const effectiveColor =
      (p?.color ?? c.background_color ?? fallbackColor) as string;

    return {
      id: c.id,
      summary: c.summary,
      sort_order: effectiveSort,
      primary: c.is_primary ?? false,
      backgroundColor: effectiveColor,
      is_mine: c.owner_user_id === user.id,
    };
  });

  // 4) Sorter: "Middag" alltid sist, ellers sort_order.
  // Hvis brukeren IKKE har egne sorteringspreferanser: vis egen kalender øverst som standard.
  merged.sort((a, b) => {
    const aMiddag = a.summary?.toLowerCase() === "middag";
    const bMiddag = b.summary?.toLowerCase() === "middag";
    if (aMiddag && !bMiddag) return 1;
    if (!aMiddag && bMiddag) return -1;
    if (!hasUserSortPrefs) {
      if (a.is_mine && !b.is_mine) return -1;
      if (!a.is_mine && b.is_mine) return 1;
    }
    return (a.sort_order ?? 0) - (b.sort_order ?? 0);
  });

  // 5) Freemium: lås alle kalendere utover den første
  const subStatus = await getSubStatus(familyId);
  const withLocked = merged.map((c, i) => ({
    ...c,
    locked: !isPaid(subStatus) && i > 0,
  }));

  return NextResponse.json(withLocked);
}
