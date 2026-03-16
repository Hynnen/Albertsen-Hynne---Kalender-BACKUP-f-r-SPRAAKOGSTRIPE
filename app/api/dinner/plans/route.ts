// app/api/dinner/plans/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { statusFromSupabaseError, normalizeSupabaseMessage } from "@/lib/supabaseError";
import { getSubStatus, isPaid } from "@/lib/subscription";
import { currentWeekMondayFriday } from "@/lib/freemiumLimits";

export const runtime = "nodejs";

async function getFamilyId(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, userId: string) {
  const { data } = await supabase
    .from("family_members")
    .select("family_id")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  return data?.family_id as string | null ?? null;
}

// GET: list plans for a week range (?from=YYYY-MM-DD&to=YYYY-MM-DD)
export async function GET(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const familyId = await getFamilyId(supabase, user.id);
  if (!familyId) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const url = new URL(req.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");

  let query = supabase
    .from("dinner_plans")
    .select("id, date, title, notes, recipe_id, added_to_calendar, calendar_event_id")
    .eq("family_id", familyId)
    .order("date", { ascending: true });

  if (from) query = query.gte("date", from);
  if (to) query = query.lte("date", to);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data ?? []);
}

// POST: upsert plan for a day
export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const familyId = await getFamilyId(supabase, user.id);
  if (!familyId) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const date = (body?.date ?? "").toString().trim(); // YYYY-MM-DD
  const title = (body?.title ?? "").toString().trim();
  if (!date) return NextResponse.json({ error: "Mangler dato" }, { status: 400 });
  if (!title) return NextResponse.json({ error: "Mangler tittel" }, { status: 400 });

  // Freemium: kun man-fre inneværende uke
  const subStatus = await getSubStatus(familyId);
  if (!isPaid(subStatus)) {
    const { monday, friday } = currentWeekMondayFriday();
    if (date < monday || date > friday) {
      return NextResponse.json(
        { error: "Freemium-planen tillater kun middagsplan for mandag–fredag i inneværende uke. Oppgrader for full tilgang.", freemium: true },
        { status: 403 }
      );
    }
  }

  const { data, error } = await supabase
    .from("dinner_plans")
    .upsert(
      {
        family_id: familyId,
        date,
        title,
        notes: body?.notes ?? null,
        recipe_id: body?.recipe_id ?? null,
        created_by: user.id,
      },
      { onConflict: "family_id,date" }
    )
    .select("id, date, title, notes, recipe_id, added_to_calendar, calendar_event_id")
    .single();

  if (error) {
    return NextResponse.json({ error: normalizeSupabaseMessage(error) }, { status: statusFromSupabaseError(error) });
  }

  // Sync title/notes to the linked calendar event (if any)
  if (data?.calendar_event_id) {
    const admin = createSupabaseAdminClient();
    await admin
      .from("events")
      .update({ title: data.title, description: data.notes ?? null })
      .eq("id", data.calendar_event_id);
  }

  return NextResponse.json({ ok: true, plan: data });
}
