// app/api/invites/claim/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({} as any));
  const { token, password } = body;

  if (!token) return NextResponse.json({ error: "Missing token" }, { status: 400 });
  if (!password || password.length < 8) return NextResponse.json({ error: "Passord må være minst 8 tegn" }, { status: 400 });

  const adminClient = createSupabaseAdminClient();

  const { data: invite, error: invErr } = await adminClient
    .from("family_invites")
    .select("email, status, expires_at")
    .eq("token", token)
    .maybeSingle();

  if (invErr || !invite) return NextResponse.json({ error: "Ugyldig invitasjon" }, { status: 400 });
  if (invite.status !== "pending") return NextResponse.json({ error: "Invitasjonen er allerede brukt eller avbrutt" }, { status: 400 });
  if (invite.expires_at && new Date(invite.expires_at) < new Date()) return NextResponse.json({ error: "Invitasjonen er utløpt" }, { status: 400 });

  const { error: createErr } = await adminClient.auth.admin.createUser({
    email: invite.email,
    password,
    email_confirm: true,
  });

  if (createErr) {
    const msg = createErr.message?.toLowerCase() ?? "";
    if (msg.includes("already") || msg.includes("registered") || (createErr as any).status === 422) {
      return NextResponse.json(
        { error: "En konto med denne e-posten finnes allerede. Bruk lenken i invitasjonse-posten, eller logg inn og aksepter invitasjonen." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: createErr.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, email: invite.email });
}
