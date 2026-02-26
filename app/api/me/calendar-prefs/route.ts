// app/api/me/calendar-prefs/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type Body = {
  calendarId: string;
  sortOrder?: number | null;
  color?: string | null;
};

function isHexColor(v: string) {
  return /^#[0-9a-fA-F]{6}$/.test(v);
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body?.calendarId) return NextResponse.json({ error: "Mangler calendarId." }, { status: 400 });

    const hasSort = Object.prototype.hasOwnProperty.call(body, "sortOrder");
    const hasColor = Object.prototype.hasOwnProperty.call(body, "color");

    const sortOrder = hasSort ? body.sortOrder : undefined;
    const color = hasColor ? body.color : undefined;

    if (sortOrder !== undefined && sortOrder !== null && (!Number.isInteger(sortOrder) || sortOrder < -9999 || sortOrder > 9999)) {
    return NextResponse.json({ error: "Ugyldig sortOrder." }, { status: 400 });
    }
    if (color !== undefined && color !== null && !isHexColor(String(color))) {
    return NextResponse.json({ error: "Ugyldig farge (må være #RRGGBB)." }, { status: 400 });
    }


  const supabase = await createSupabaseServerClient();
  const { data: userRes } = await supabase.auth.getUser();
  const user = userRes.user;
  if (!user) return NextResponse.json({ error: "Ikke innlogget." }, { status: 401 });

  // Valider at calendar finnes og at bruker har tilgang (via calendars + family_members)
  // Tilpass gjerne hvis dere har enklere helper/RPC.
  const { data: cal, error: calErr } = await supabase
    .from("calendars")
    .select("id, family_id")
    .eq("id", body.calendarId)
    .maybeSingle();

  if (calErr) return NextResponse.json({ error: calErr.message }, { status: 400 });
  if (!cal) return NextResponse.json({ error: "Kalender finnes ikke." }, { status: 404 });

  const { data: member, error: memErr } = await supabase
    .from("family_members")
    .select("family_id")
    .eq("family_id", cal.family_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (memErr) return NextResponse.json({ error: memErr.message }, { status: 400 });
  if (!member) return NextResponse.json({ error: "Ingen tilgang til denne kalenderen." }, { status: 403 });

  const patch: any = {
    user_id: user.id,
    calendar_id: body.calendarId,
    updated_at: new Date().toISOString(),
    };

    if (hasSort) patch.sort_order = body.sortOrder; // number | null
    if (hasColor) patch.color = body.color;         // string | null

    const { error } = await supabase
    .from("calendar_user_prefs")
    .upsert(patch);


  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ ok: true });
}
