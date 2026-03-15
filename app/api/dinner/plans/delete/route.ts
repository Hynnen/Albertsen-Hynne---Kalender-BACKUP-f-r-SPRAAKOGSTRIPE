// app/api/dinner/plans/delete/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { statusFromSupabaseError, normalizeSupabaseMessage } from "@/lib/supabaseError";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const id = body?.id as string | undefined;
  if (!id) return NextResponse.json({ error: "Mangler id" }, { status: 400 });

  // Fetch the plan first so we know which calendar event to delete
  const { data: plan } = await supabase
    .from("dinner_plans")
    .select("calendar_event_id")
    .eq("id", id)
    .maybeSingle();

  const { error } = await supabase
    .from("dinner_plans")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: normalizeSupabaseMessage(error) }, { status: statusFromSupabaseError(error) });
  }

  // Delete the linked calendar event if one exists
  if (plan?.calendar_event_id) {
    const admin = createSupabaseAdminClient();
    await admin.from("events").delete().eq("id", plan.calendar_event_id);
  }

  return NextResponse.json({ ok: true });
}
