// app/api/shopping/items/update/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { statusFromSupabaseError, normalizeSupabaseMessage } from "@/lib/supabaseError";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const id = (body?.id ?? "").toString().trim();
  const name = (body?.name ?? "").toString().trim();
  if (!id) return NextResponse.json({ error: "Mangler id" }, { status: 400 });
  if (!name) return NextResponse.json({ error: "Mangler navn" }, { status: 400 });

  const categoryId = body?.category_id ?? null;

  const { error } = await supabase
    .from("shopping_items")
    .update({ name, quantity: body?.quantity ?? null, category_id: categoryId })
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: normalizeSupabaseMessage(error) }, { status: statusFromSupabaseError(error) });
  }
  return NextResponse.json({ ok: true });
}
