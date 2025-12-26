// app/api/calendars/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = createSupabaseServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Finn family_id fra membership (første familie foreløpig)
  const { data: memberships, error: mErr } = await supabase
    .from("family_members")
    .select("family_id")
    .eq("user_id", user.id)
    .limit(1);

  if (mErr) return NextResponse.json({ error: mErr.message }, { status: 400 });

  const familyId = memberships?.[0]?.family_id;
  if (!familyId) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const { data, error } = await supabase
    .from("calendars")
    .select("id, summary, is_primary, background_color, sort_order")
    .eq("family_id", familyId)
    .order("sort_order", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Returner samme shape som UI forventer
  return NextResponse.json(
    (data ?? []).map((c) => ({
      id: c.id,
      summary: c.summary,
      sort_order: c.sort_order ?? null, 
      primary: c.is_primary ?? false,
      backgroundColor: c.background_color ?? undefined,
    }))
  );

}
