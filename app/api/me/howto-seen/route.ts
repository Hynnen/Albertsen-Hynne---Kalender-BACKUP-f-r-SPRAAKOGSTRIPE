// app/api/me/howto-seen/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

// GET: har brukeren sett howto-videoen?
export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ seen: false });

  const { data } = await supabase
    .from("profiles")
    .select("howto_seen")
    .eq("id", user.id)
    .maybeSingle();

  return NextResponse.json({ seen: data?.howto_seen ?? false });
}

// POST: merk som sett (ikke vis igjen)
export async function POST() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await supabase
    .from("profiles")
    .upsert({ id: user.id, howto_seen: true, updated_at: new Date().toISOString() });

  return NextResponse.json({ ok: true });
}
