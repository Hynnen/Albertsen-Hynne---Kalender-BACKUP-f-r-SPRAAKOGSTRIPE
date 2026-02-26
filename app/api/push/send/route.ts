import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sendPushToFamily } from "@/lib/push";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: membership } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (!["admin", "parent"].includes(membership.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const { title, body: msgBody, targetUserIds } = body;

  if (!title || !msgBody) {
    return NextResponse.json({ error: "title og body er påkrevd" }, { status: 400 });
  }

  const sent = await sendPushToFamily(membership.family_id, { title, body: msgBody }, targetUserIds);
  return NextResponse.json({ ok: true, sent });
}
