import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type Body = {
  fullcalendarHeaderBg?: string | null;
};

function isHexColor(v: string) {
  return /^#[0-9a-fA-F]{6}$/.test(v);
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body) return NextResponse.json({ error: "Mangler payload." }, { status: 400 });

  if ("fullcalendarHeaderBg" in body && body.fullcalendarHeaderBg !== null) {
    const v = String(body.fullcalendarHeaderBg);
    if (!isHexColor(v)) return NextResponse.json({ error: "Ugyldig farge (#RRGGBB)." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return NextResponse.json({ error: "Ikke innlogget." }, { status: 401 });

  const patch: any = { user_id: user.id, updated_at: new Date().toISOString() };
  if ("fullcalendarHeaderBg" in body) patch.fullcalendar_header_bg = body.fullcalendarHeaderBg;

  const { error } = await supabase.from("user_ui_prefs").upsert(patch);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ ok: true });
}

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: pref, error } = await supabase
    .from("user_ui_prefs")
    .select("fullcalendar_header_bg")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({
    fullcalendarHeaderBg: pref?.fullcalendar_header_bg ?? "#17211d",
  });
}

