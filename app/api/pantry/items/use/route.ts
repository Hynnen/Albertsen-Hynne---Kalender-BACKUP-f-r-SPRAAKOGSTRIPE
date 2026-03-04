// app/api/pantry/items/use/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: membership } = await supabase
    .from("family_members")
    .select("family_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const id = (body?.id ?? "").toString().trim();
  if (!id) return NextResponse.json({ error: "Mangler id" }, { status: 400 });

  const addToShopping: boolean = body?.add_to_shopping === true;

  const admin = createSupabaseAdminClient();

  // Fetch item before deleting (need name/category for shopping list)
  const { data: item } = await admin
    .from("pantry_items")
    .select("id, name, quantity, category_id, family_id")
    .eq("id", id)
    .eq("family_id", membership.family_id)
    .maybeSingle();

  if (!item) return NextResponse.json({ error: "Vare ikke funnet" }, { status: 404 });

  // Delete pantry item
  const { error: deleteError } = await admin
    .from("pantry_items")
    .delete()
    .eq("id", id)
    .eq("family_id", membership.family_id);

  if (deleteError) return NextResponse.json({ error: deleteError.message }, { status: 400 });

  // Optionally add to shopping list
  if (addToShopping) {
    await admin
      .from("shopping_items")
      .insert({
        family_id: membership.family_id,
        name: item.name,
        quantity: item.quantity ?? null,
        category_id: item.category_id ?? null,
        done: false,
        created_by: user.id,
      });
  }

  return NextResponse.json({ ok: true });
}
