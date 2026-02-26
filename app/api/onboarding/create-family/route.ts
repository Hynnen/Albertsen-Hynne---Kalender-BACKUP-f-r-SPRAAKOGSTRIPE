// app/api/onboarding/create-family/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function safeFamilyName(v: string) {
  const s = String(v ?? "").trim().slice(0, 60);
  return s || "Familie";
}

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const familyName = safeFamilyName(body.familyName);

  // Valgfritt: hvis du vil stoppe opprettelse når user allerede er medlem, behold denne
  const { data: existing, error: exErr } = await supabase
    .from("family_members")
    .select("family_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (exErr) return NextResponse.json({ error: exErr.message }, { status: 400 });
  if (existing?.family_id) {
    return NextResponse.json({
      error: "Du er allerede medlem av en familie. Logg inn med en annen e-post for å opprette ny familie.",
    }, { status: 400 });
  }

  // ✅ Én operasjon som går forbi RLS via SECURITY DEFINER
  const { data: rpcData, error } = await supabase.rpc("create_family", { p_name: familyName });

  if (error) {
    // PostgREST kan feile med serialisering ("Cannot coerce the result to a single JSON object")
    // selv om funksjonen kjørte ferdig og opprettet familien i databasen.
    // Sjekk om family_members-posten ble opprettet, og returner suksess i så fall.
    const { data: newMem } = await supabase
      .from("family_members")
      .select("family_id")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();

    if (!newMem?.family_id) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true, familyId: newMem.family_id });
  }

  // Håndter at create_family kan returnere enten en skalær UUID eller en TABLE-rad
  const familyId = Array.isArray(rpcData)
    ? (rpcData[0]?.family_id ?? rpcData[0]?.id ?? rpcData[0])
    : rpcData;

  return NextResponse.json({ ok: true, familyId });
}
