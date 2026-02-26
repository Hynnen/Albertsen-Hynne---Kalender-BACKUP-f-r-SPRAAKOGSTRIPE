// app/api/calendars/order/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const calendarId = String(body.calendarId ?? "");
  const sortOrder = Number(body.sortOrder);

  if (!calendarId) return NextResponse.json({ error: "Missing calendarId" }, { status: 400 });
  if (!Number.isFinite(sortOrder)) return NextResponse.json({ error: "Invalid sortOrder" }, { status: 400 });

  const { error } = await supabase.rpc("update_calendar_order", {
    p_calendar_id: calendarId,
    p_sort_order: sortOrder,
  });

  if (error) {
    const msg = error.message ?? "Failed to update order";
    const status = msg === "Forbidden" ? 403 : msg === "Calendar not found" ? 404 : 400;
    return NextResponse.json({ error: msg }, { status });
  }

  return NextResponse.json({ ok: true });
}
export async function GET() {
  return NextResponse.json({ ok: true });
}