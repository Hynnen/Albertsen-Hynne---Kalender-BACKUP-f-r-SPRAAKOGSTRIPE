import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Auth session missing" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const password = String(body.password ?? "");
  const token = String(body.token ?? "").trim();

  if (password.length < 8) return NextResponse.json({ error: "Passord må være minst 8 tegn." }, { status: 400 });
  if (!token) return NextResponse.json({ error: "Mangler invite-token." }, { status: 400 });

  // 1) Sett passord på innlogget bruker
  const { error: pwErr } = await supabase.auth.updateUser({ password });
  if (pwErr) return NextResponse.json({ error: pwErr.message }, { status: 400 });

  // 2) Aksepter invitasjon (din eksisterende route)
  const r = await fetch(new URL("/api/invites/accept", req.url), {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie: req.headers.get("cookie") ?? "" },
    body: JSON.stringify({ token }),
  });

  const j = await r.json().catch(() => ({}));
  if (!r.ok) return NextResponse.json({ error: j?.error ?? "Kunne ikke akseptere invitasjonen." }, { status: r.status });

  return NextResponse.json({ ok: true });
}
