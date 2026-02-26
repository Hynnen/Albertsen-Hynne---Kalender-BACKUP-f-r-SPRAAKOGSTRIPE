// app/api/auth/update-password/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { password } = await req.json().catch(() => ({}));
  const pw = String(password ?? "");

  if (pw.length < 8) return NextResponse.json({ error: "Passord må være minst 8 tegn." }, { status: 400 });

  const supabase = await createSupabaseServerClient();
  const { data: userRes } = await supabase.auth.getUser();
  if (!userRes?.user) return NextResponse.json({ error: "Ikke innlogget." }, { status: 401 });

  const { error } = await supabase.auth.updateUser({ password: pw });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ ok: true });
}
