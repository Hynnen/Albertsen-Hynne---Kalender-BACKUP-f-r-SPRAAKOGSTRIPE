// app/api/admin/feedback/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const SUPERADMIN_EMAIL = process.env.SUPERADMIN_EMAIL ?? "";

async function assertSuperadmin() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { user: null, error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };

  if (!SUPERADMIN_EMAIL || user.email !== SUPERADMIN_EMAIL) {
    return { user: null, error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }

  return { user, error: null };
}

export async function GET() {
  const { error } = await assertSuperadmin();
  if (error) return error;

  const adminClient = createSupabaseAdminClient();
  const { data, error: dbError } = await adminClient
    .from("feedback")
    .select("id, type, subject, message, email, page_url, created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function DELETE(req: Request) {
  const { error } = await assertSuperadmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const id = (body?.id ?? "").toString().trim();
  if (!id) return NextResponse.json({ error: "Mangler id" }, { status: 400 });

  const adminClient = createSupabaseAdminClient();
  const { error: dbError } = await adminClient.from("feedback").delete().eq("id", id);
  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
