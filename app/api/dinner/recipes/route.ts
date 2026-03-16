// app/api/dinner/recipes/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { statusFromSupabaseError, normalizeSupabaseMessage } from "@/lib/supabaseError";
import { getSubStatus, isPaid } from "@/lib/subscription";
import { FREEMIUM } from "@/lib/freemiumLimits";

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

// GET: list recipes
export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const familyId = await getFamilyId(supabase, user.id);
  if (!familyId) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const { data, error } = await supabase
    .from("dinner_recipes")
    .select("id, title, notes, ingredients, created_at")
    .eq("family_id", familyId)
    .order("title", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data ?? []);
}

// POST: create recipe
export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const familyId = await getFamilyId(supabase, user.id);
  if (!familyId) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const title = (body?.title ?? "").toString().trim();
  if (!title) return NextResponse.json({ error: "Mangler tittel" }, { status: 400 });

  // Freemium: maks 5 oppskrifter
  const subStatus = await getSubStatus(familyId);
  if (!isPaid(subStatus)) {
    const { count } = await supabase
      .from("dinner_recipes")
      .select("id", { count: "exact", head: true })
      .eq("family_id", familyId);
    if ((count ?? 0) >= FREEMIUM.MAX_RECIPES) {
      return NextResponse.json(
        { error: `Freemium-planen tillater maks ${FREEMIUM.MAX_RECIPES} oppskrifter. Oppgrader for ubegrenset tilgang.`, freemium: true },
        { status: 403 }
      );
    }
  }

  const ingredients = Array.isArray(body?.ingredients) ? body.ingredients : [];

  const { data, error } = await supabase
    .from("dinner_recipes")
    .insert({
      family_id: familyId,
      title,
      notes: body?.notes ?? null,
      ingredients,
      created_by: user.id,
    })
    .select("id, title, notes, ingredients, created_at")
    .single();

  if (error) {
    return NextResponse.json({ error: normalizeSupabaseMessage(error) }, { status: statusFromSupabaseError(error) });
  }
  return NextResponse.json({ ok: true, recipe: data });
}
