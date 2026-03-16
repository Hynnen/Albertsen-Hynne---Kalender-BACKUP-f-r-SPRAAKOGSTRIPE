import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSubStatus, isPaid } from "@/lib/subscription";
import { FREEMIUM } from "@/lib/freemiumLimits";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { summary } = await req.json().catch(() => ({}));
  const s = String(summary ?? "").trim();
  if (!s) return NextResponse.json({ error: "Missing summary" }, { status: 400 });

  const { data: me, error: meErr } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (meErr) return NextResponse.json({ error: meErr.message }, { status: 400 });
  if (!me) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (me.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  // Freemium: maks 2 kalendere
  const subStatus = await getSubStatus(me.family_id);
  if (!isPaid(subStatus)) {
    const { count } = await supabase
      .from("calendars")
      .select("id", { count: "exact", head: true })
      .eq("family_id", me.family_id);
    if ((count ?? 0) >= FREEMIUM.MAX_CALENDARS) {
      return NextResponse.json(
        { error: `Freemium-planen tillater maks ${FREEMIUM.MAX_CALENDARS} kalender. Oppgrader for ubegrenset tilgang.`, freemium: true },
        { status: 403 }
      );
    }
  }

  const { data, error } = await supabase
    .from("calendars")
    .insert({ family_id: me.family_id, summary: s })
    .select("id, summary, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, calendar: data });
}
