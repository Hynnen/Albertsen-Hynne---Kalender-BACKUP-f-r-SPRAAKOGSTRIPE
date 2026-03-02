// app/api/invites/validate/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token");
  if (!token) return NextResponse.json({ valid: false, error: "Missing token" });

  const adminClient = createSupabaseAdminClient();
  const { data, error } = await adminClient
    .from("family_invites")
    .select("email, status, expires_at")
    .eq("token", token)
    .maybeSingle();

  if (error || !data) return NextResponse.json({ valid: false, error: "Ugyldig invitasjon" });
  if (data.status !== "pending") return NextResponse.json({ valid: false, error: "Invitasjonen er allerede brukt eller avbrutt" });
  if (data.expires_at && new Date(data.expires_at) < new Date()) return NextResponse.json({ valid: false, error: "Invitasjonen er utløpt" });

  return NextResponse.json({ valid: true, email: data.email });
}
