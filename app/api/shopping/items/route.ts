// app/api/shopping/items/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { statusFromSupabaseError, normalizeSupabaseMessage } from "@/lib/supabaseError";
import { getSubStatus, isPaid } from "@/lib/subscription";

export const runtime = "nodejs";

async function getFamilyId(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, userId: string) {
  const { data, error } = await supabase
    .from("family_members")
    .select("family_id")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return data.family_id as string;
}

// GET: list items
export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const familyId = await getFamilyId(supabase, user.id);
  if (!familyId) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const { data, error } = await supabase
    .from("shopping_items")
    .select("id, name, quantity, done, category_id, created_at")
    .eq("family_id", familyId)
    .order("created_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data ?? []);
}

// POST: create item
export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const familyId = await getFamilyId(supabase, user.id);
  if (!familyId) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const name = (body?.name ?? "").toString().trim();
  if (!name) return NextResponse.json({ error: "Mangler navn" }, { status: 400 });

  const subStatus = await getSubStatus(familyId);
  const categoryId = isPaid(subStatus) ? (body?.category_id ?? null) : null;

  const { data, error } = await supabase
    .from("shopping_items")
    .insert({
      family_id: familyId,
      name,
      quantity: body?.quantity ?? null,
      category_id: categoryId,
      done: false,
      created_by: user.id,
    })
    .select("id, name, quantity, done, category_id, created_at")
    .single();

  if (error) {
    return NextResponse.json({ error: normalizeSupabaseMessage(error) }, { status: statusFromSupabaseError(error) });
  }
  return NextResponse.json({ ok: true, item: data });
}
