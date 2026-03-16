// app/api/superadmin/subscriptions/[familyId]/events/route.ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

function isSuperAdmin(email: string | undefined | null): boolean {
  const sa = process.env.SUPERADMIN_EMAIL ?? "";
  return !!(sa && email === sa);
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ familyId: string }> }) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !isSuperAdmin(user.email)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { familyId } = await params;
  const admin = createSupabaseAdminClient();

  const { data, error } = await admin
    .from("subscription_events")
    .select("id, event_type, payload, created_at")
    .eq("family_id", familyId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ events: data ?? [] });
}
