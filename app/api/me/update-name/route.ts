// app/api/me/update-name/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { displayName } = await req.json().catch(() => ({}));

  const name = String(displayName ?? "").trim();
  if (!name) return NextResponse.json({ error: "Mangler navn." }, { status: 400 });
  if (name.length > 80) return NextResponse.json({ error: "Navn er for langt." }, { status: 400 });

  const supabase = await createSupabaseServerClient();
  const { data: userRes, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userRes?.user) return NextResponse.json({ error: "Ikke innlogget." }, { status: 401 });

  const userId = userRes.user.id;

  const { error } = await supabase
    .from("profiles")
    .upsert({ id: userId, display_name: name, updated_at: new Date().toISOString() });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
