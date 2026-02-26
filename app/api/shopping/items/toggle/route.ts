// app/api/shopping/items/toggle/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { statusFromSupabaseError, normalizeSupabaseMessage } from "@/lib/supabaseError";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const id = body?.id as string | undefined;
  if (!id) return NextResponse.json({ error: "Mangler id" }, { status: 400 });
  if (typeof body?.done !== "boolean") return NextResponse.json({ error: "Mangler done" }, { status: 400 });

  const { error } = await supabase
    .from("shopping_items")
    .update({ done: body.done })
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: normalizeSupabaseMessage(error) }, { status: statusFromSupabaseError(error) });
  }
  return NextResponse.json({ ok: true });
}
