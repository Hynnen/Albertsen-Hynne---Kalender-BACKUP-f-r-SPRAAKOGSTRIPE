// app/api/pantry/barcode/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const SUPERADMIN_EMAIL = process.env.SUPERADMIN_EMAIL ?? "";
const KASSAL_API_KEY = process.env.KASSAL_API_KEY ?? "";

async function getSuperadminFamilyId(admin: ReturnType<typeof createSupabaseAdminClient>): Promise<string | null> {
  if (!SUPERADMIN_EMAIL) return null;

  const { data: { users } } = await admin.auth.admin.listUsers();
  const superadmin = users.find((u) => u.email === SUPERADMIN_EMAIL);
  if (!superadmin) return null;

  const { data } = await admin
    .from("family_members")
    .select("family_id")
    .eq("user_id", superadmin.id)
    .limit(1)
    .maybeSingle();

  return data?.family_id ?? null;
}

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
  const code = (body?.code ?? "").toString().trim();
  const source: string = (body?.source ?? "kassal").toString().trim();

  if (!code) return NextResponse.json({ error: "Mangler strekkode" }, { status: 400 });
  if (!["kassal", "openfoodfacts"].includes(source)) {
    return NextResponse.json({ error: "Ugyldig kilde" }, { status: 400 });
  }

  if (source === "kassal") {
    // Kassal.app er kun tilgjengelig for superadmin-familien
    const admin = createSupabaseAdminClient();
    const superadminFamilyId = await getSuperadminFamilyId(admin);
    if (!superadminFamilyId || membership.family_id !== superadminFamilyId) {
      return NextResponse.json({ error: "Kassal.app er kun tilgjengelig for testfamilien" }, { status: 403 });
    }

    if (!KASSAL_API_KEY) {
      return NextResponse.json({ error: "KASSAL_API_KEY ikke konfigurert" }, { status: 500 });
    }

    const res = await fetch(`https://kassal.app/api/v1/products/ean/${encodeURIComponent(code)}`, {
      headers: { Authorization: `Bearer ${KASSAL_API_KEY}` },
    });

    if (!res.ok) {
      return NextResponse.json({ found: false });
    }

    const json = await res.json();
    const product = json?.data?.products?.[0] ?? json?.data ?? null;

    if (!product) return NextResponse.json({ found: false });

    return NextResponse.json({
      found: true,
      name: product.name ?? null,
      brand: product.brand ?? null,
      image_url: product.image ?? null,
    });
  }

  // OpenFoodFacts
  const res = await fetch(`https://world.openfoodfacts.org/api/v0/product/${encodeURIComponent(code)}.json`);

  if (!res.ok) {
    return NextResponse.json({ found: false });
  }

  const json = await res.json();
  if (json.status !== 1 || !json.product) {
    return NextResponse.json({ found: false });
  }

  const p = json.product;
  return NextResponse.json({
    found: true,
    name: p.product_name_no ?? p.product_name ?? null,
    brand: p.brands ?? null,
    image_url: p.image_url ?? null,
  });
}
