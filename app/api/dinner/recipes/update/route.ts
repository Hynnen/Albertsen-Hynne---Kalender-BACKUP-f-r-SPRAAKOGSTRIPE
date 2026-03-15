// app/api/dinner/recipes/update/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { statusFromSupabaseError, normalizeSupabaseMessage } from "@/lib/supabaseError";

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

// POST: update recipe { id, title, notes? }
export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const familyId = await getFamilyId(supabase, user.id);
  if (!familyId) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const id = (body?.id ?? "").toString().trim();
  const title = (body?.title ?? "").toString().trim();
  if (!id) return NextResponse.json({ error: "Mangler id" }, { status: 400 });
  if (!title) return NextResponse.json({ error: "Mangler tittel" }, { status: 400 });

  const ingredients = Array.isArray(body?.ingredients) ? body.ingredients : [];

  const { data, error } = await supabase
    .from("dinner_recipes")
    .update({ title, notes: body?.notes ?? null, ingredients })
    .eq("id", id)
    .eq("family_id", familyId)
    .select("id, title, notes, ingredients, created_at")
    .single();

  if (error) {
    return NextResponse.json({ error: normalizeSupabaseMessage(error) }, { status: statusFromSupabaseError(error) });
  }

  // Propagate new title to all dinner plans using this recipe, and their calendar events
  const admin = createSupabaseAdminClient();
  const { data: updatedPlans } = await admin
    .from("dinner_plans")
    .update({ title })
    .eq("recipe_id", id)
    .eq("family_id", familyId)
    .select("calendar_event_id");

  if (updatedPlans) {
    const eventIds = updatedPlans.map((p) => p.calendar_event_id).filter(Boolean) as string[];
    if (eventIds.length > 0) {
      await admin.from("events").update({ title }).in("id", eventIds);
    }
  }

  return NextResponse.json({ ok: true, recipe: data });
}
