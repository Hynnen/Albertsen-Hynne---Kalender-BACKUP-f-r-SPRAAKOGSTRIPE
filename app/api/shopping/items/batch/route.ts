// app/api/shopping/items/batch/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSubStatus, isPaid } from "@/lib/subscription";

export const runtime = "nodejs";

async function getFamilyId(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, userId: string) {
  const { data } = await supabase
    .from("family_members")
    .select("family_id")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  return data?.family_id as string | null ?? null;
}

// POST: batch-legg til varer i handlelisten
// Body: { items: { name: string; quantity?: string; category_id?: string }[] }
export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const familyId = await getFamilyId(supabase, user.id);
  if (!familyId) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const rawItems: { name: string; quantity?: string; category_id?: string }[] = body?.items ?? [];
  const validItems = rawItems.filter((i) => typeof i.name === "string" && i.name.trim());

  if (validItems.length === 0) return NextResponse.json({ error: "Ingen gyldige varer" }, { status: 400 });

  const subStatus = await getSubStatus(familyId);
  const paid = isPaid(subStatus);

  const rows = validItems.map((i) => ({
    family_id: familyId,
    name: i.name.trim(),
    quantity: i.quantity?.trim() || null,
    category_id: paid ? (i.category_id ?? null) : null,
    done: false,
    created_by: user.id,
  }));

  const { data, error } = await supabase
    .from("shopping_items")
    .insert(rows)
    .select("id, name, quantity, done, category_id, created_at");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, items: data ?? [] });
}
