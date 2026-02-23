// app/api/auth/lookup-username/route.ts
// Offentlig endepunkt: slår opp syntetisk intern e-post fra brukernavn.
// Ingen sikkerhetsrisiko – e-posten er aldri en ekte e-postadresse.
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const username = (searchParams.get("username") ?? "").trim().toLowerCase();

  if (!username) return NextResponse.json({ error: "Mangler brukernavn" }, { status: 400 });

  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("profiles")
    .select("email")
    .eq("username", username)
    .maybeSingle();

  if (!data?.email) return NextResponse.json({ error: "Ukjent brukernavn" }, { status: 404 });

  return NextResponse.json({ email: data.email });
}
