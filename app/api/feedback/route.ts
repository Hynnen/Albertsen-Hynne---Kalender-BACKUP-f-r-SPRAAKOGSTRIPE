// app/api/feedback/route.ts
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);

  const type = (body?.type ?? "contact").toString().trim();
  const subject = (body?.subject ?? "").toString().trim() || null;
  const message = (body?.message ?? "").toString().trim();
  const pageUrl = (body?.page_url ?? "").toString().trim() || null;

  if (!message) {
    return NextResponse.json({ error: "Mangler beskrivelse" }, { status: 400 });
  }

  // Hent bruker-id og e-post hvis innlogget
  let userId: string | null = null;
  let userEmail: string | null = (body?.email ?? "").toString().trim() || null;

  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      userId = user.id;
      if (!userEmail && user.email) userEmail = user.email;
    }
  } catch {
    // Ikke innlogget er OK — anonym tilbakemelding
  }

  const adminClient = createSupabaseAdminClient();
  const { error } = await adminClient.from("feedback").insert({
    type,
    subject,
    message,
    email: userEmail,
    user_id: userId,
    page_url: pageUrl,
  });

  if (error) {
    console.error("Feedback insert error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
