// app/api/shopping/categories/route.ts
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

// GET: list categories
export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const familyId = await getFamilyId(supabase, user.id);
  if (!familyId) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const { data, error } = await supabase
    .from("shopping_categories")
    .select("id, name, sort_order")
    .eq("family_id", familyId)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data ?? []);
}

// POST: create category
export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const familyId = await getFamilyId(supabase, user.id);
  if (!familyId) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const name = (body?.name ?? "").toString().trim();
  if (!name) return NextResponse.json({ error: "Mangler navn" }, { status: 400 });

  // Freemium: ingen handleliste-kategorier
  const subStatus = await getSubStatus(familyId);
  if (!isPaid(subStatus)) {
    return NextResponse.json(
      { error: "Handleliste-kategorier krever betalt abonnement. Oppgrader for å bruke denne funksjonen.", freemium: true },
      { status: 403 }
    );
  }

  const { data, error } = await supabase
    .from("shopping_categories")
    .insert({ family_id: familyId, name, sort_order: body?.sort_order ?? 0 })
    .select("id, name, sort_order")
    .single();

  if (error) {
    return NextResponse.json({ error: normalizeSupabaseMessage(error) }, { status: statusFromSupabaseError(error) });
  }
  return NextResponse.json({ ok: true, category: data });
}
