// app/api/admin/calendars/set-owner/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: me } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!me) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (me.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const calendarId = (body?.calendarId ?? "").toString().trim();
  const userId: string | null = body?.userId ?? null;

  if (!calendarId) return NextResponse.json({ error: "Mangler calendarId" }, { status: 400 });

  const admin = createSupabaseAdminClient();

  // Verifiser at kalenderen tilhører familien
  const { data: cal } = await admin
    .from("calendars")
    .select("id")
    .eq("id", calendarId)
    .eq("family_id", me.family_id)
    .maybeSingle();

  if (!cal) return NextResponse.json({ error: "Kalender ikke funnet" }, { status: 404 });

  // Hvis userId er satt, verifiser at brukeren er i familien
  if (userId) {
    const { data: target } = await admin
      .from("family_members")
      .select("user_id")
      .eq("family_id", me.family_id)
      .eq("user_id", userId)
      .maybeSingle();

    if (!target) return NextResponse.json({ error: "Bruker ikke funnet i familien" }, { status: 404 });
  }

  const { error } = await admin
    .from("calendars")
    .update({ owner_user_id: userId })
    .eq("id", calendarId);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ ok: true });
}
