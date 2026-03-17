import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type ViewPrefs = {
  defaultView?: "person" | "full" | "month";
  fullCalFit?: boolean;
  fullCalTranspose?: boolean;
  defaultPage?: "calendar" | "ukepenger" | "shopping" | "dinner" | "recipes";
  swipeNavEnabled?: boolean;
};

type Body = {
  fullcalendarHeaderBg?: string | null;
  viewPrefs?: ViewPrefs;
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
  if ("viewPrefs" in body && body.viewPrefs) patch.view_prefs = body.viewPrefs;

  const { error } = await supabase.from("user_ui_prefs").upsert(patch);
  if (error) {
    // If view_prefs column doesn't exist yet, retry without it
    const { view_prefs, ...patchWithout } = patch;
    const { error: error2 } = await supabase.from("user_ui_prefs").upsert(patchWithout);
    if (error2) return NextResponse.json({ error: error2.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: pref, error } = await supabase
    .from("user_ui_prefs")
    .select("fullcalendar_header_bg, view_prefs")
    .eq("user_id", user.id)
    .maybeSingle();

  // If the column doesn't exist yet (migration not run), fall back to just the bg color
  if (error) {
    const { data: prefFallback } = await supabase
      .from("user_ui_prefs")
      .select("fullcalendar_header_bg")
      .eq("user_id", user.id)
      .maybeSingle();
    return NextResponse.json({
      fullcalendarHeaderBg: prefFallback?.fullcalendar_header_bg ?? "#17211d",
      viewPrefs: {} as ViewPrefs,
    });
  }

  return NextResponse.json({
    fullcalendarHeaderBg: pref?.fullcalendar_header_bg ?? "#17211d",
    viewPrefs: (pref?.view_prefs ?? {}) as ViewPrefs,
  });
}
