// app/api/chores/lists/repeat/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

async function getMembership(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, userId: string) {
  const { data } = await supabase.from("family_members").select("family_id, role").eq("user_id", userId).limit(1).maybeSingle();
  return data as { family_id: string; role: string } | null;
}

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (!["admin", "parent"].includes(membership.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = await req.json().catch(() => null);
  const id = (body?.id ?? "").toString().trim();
  const repeatWeekly: boolean = body?.repeatWeekly === true;
  if (!id) return NextResponse.json({ error: "Mangler id" }, { status: 400 });
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("chore_lists").update({ repeat_weekly: repeatWeekly }).eq("id", id).eq("family_id", membership.family_id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
