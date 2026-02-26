// app/api/admin/calendars/delete/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const calendarId = String(body.calendarId ?? "");
  const force = Boolean(body.force ?? false);

  if (!calendarId) return NextResponse.json({ error: "Missing calendarId" }, { status: 400 });

  // Kall SECURITY DEFINER RPC
  const { error } = await supabase.rpc("delete_calendar", {
    p_calendar_id: calendarId,
    p_force: force,
  });

  if (error) {
    // Hvis RPC sier "Calendar has X events" → gi 409 så UI kan tilby force
    if (String(error.message).startsWith("Calendar has")) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    // Forbidden / not found
    const msg = error.message ?? "Failed to delete calendar";
    const status = msg === "Forbidden" ? 403 : msg === "Calendar not found" ? 404 : 400;
    return NextResponse.json({ error: msg }, { status });
  }

  return NextResponse.json({ ok: true });
}
