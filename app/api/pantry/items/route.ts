// app/api/pantry/items/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSubStatus, isPaid } from "@/lib/subscription";

export const runtime = "nodejs";

async function getMembership(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, userId: string) {
  const { data } = await supabase
    .from("family_members")
    .select("family_id")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  return data as { family_id: string } | null;
}

function expiryScore(expiryDate: string | null): number {
  if (!expiryDate) return 3; // no date → last
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(expiryDate);
  const diffDays = Math.floor((exp.getTime() - today.getTime()) / 86400000);
  if (diffDays < 0) return 0;   // expired → first
  if (diffDays <= 3) return 1;  // expiring soon
  return 2;                     // ok
}

export async function GET(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const subStatus = await getSubStatus(membership.family_id);
  if (!isPaid(subStatus)) {
    return NextResponse.json(
      { error: "Matlager krever betalt abonnement. Oppgrader for å bruke denne funksjonen.", freemium: true },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const locationId = searchParams.get("location_id");

  const admin = createSupabaseAdminClient();
  let query = admin
    .from("pantry_items")
    .select("id, location_id, category_id, name, quantity, expiry_date, added_date, notes, barcode, product_image_url, created_at")
    .eq("family_id", membership.family_id)
    .order("created_at", { ascending: true });

  if (locationId) query = query.eq("location_id", locationId);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Sort: expired → expiring soon → ok → no date
  const sorted = (data ?? []).sort((a, b) => {
    const sa = expiryScore(a.expiry_date);
    const sb = expiryScore(b.expiry_date);
    if (sa !== sb) return sa - sb;
    // Within same bucket, sort by expiry ascending (earliest first)
    if (a.expiry_date && b.expiry_date) return a.expiry_date.localeCompare(b.expiry_date);
    return a.name.localeCompare(b.name);
  });

  return NextResponse.json(sorted);
}

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const membership = await getMembership(supabase, user.id);
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const subStatus2 = await getSubStatus(membership.family_id);
  if (!isPaid(subStatus2)) {
    return NextResponse.json(
      { error: "Matlager krever betalt abonnement. Oppgrader for å bruke denne funksjonen.", freemium: true },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const name = (body?.name ?? "").toString().trim();
  const locationId = (body?.location_id ?? "").toString().trim();

  if (!name) return NextResponse.json({ error: "Mangler navn" }, { status: 400 });
  if (!locationId) return NextResponse.json({ error: "Mangler location_id" }, { status: 400 });

  const admin = createSupabaseAdminClient();

  // Verify location belongs to this family
  const { data: loc } = await admin
    .from("pantry_locations")
    .select("id")
    .eq("id", locationId)
    .eq("family_id", membership.family_id)
    .maybeSingle();
  if (!loc) return NextResponse.json({ error: "Ugyldig lager" }, { status: 400 });

  const { data, error } = await admin
    .from("pantry_items")
    .insert({
      family_id: membership.family_id,
      location_id: locationId,
      category_id: body?.category_id ?? null,
      name,
      quantity: body?.quantity?.toString().trim() || null,
      expiry_date: body?.expiry_date || null,
      added_date: new Date().toISOString().slice(0, 10),
      notes: body?.notes?.toString().trim() || null,
      barcode: body?.barcode?.toString().trim() || null,
      product_image_url: body?.product_image_url?.toString().trim() || null,
      created_by: user.id,
    })
    .select("id, location_id, category_id, name, quantity, expiry_date, added_date, notes, barcode, product_image_url, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, item: data });
}
