// app/api/me/update-vipps/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { vippsNumber } = await req.json().catch(() => ({}));

  const num = String(vippsNumber ?? "").trim().replace(/\s/g, "");

  // Tillat tom streng (slette nummeret), ellers valider 8 norske siffer
  if (num !== "" && !/^\d{8}$/.test(num)) {
    return NextResponse.json({ error: "Vipps-nummer må være 8 sifre (norsk mobilnummer)" }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: userRes, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userRes?.user) return NextResponse.json({ error: "Ikke innlogget." }, { status: 401 });

  const { error } = await supabase
    .from("profiles")
    .upsert({ id: userRes.user.id, vipps_number: num || null, updated_at: new Date().toISOString() });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
