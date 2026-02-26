import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { token } = await req.json().catch(() => ({}));
  const t = String(token ?? "").trim();
  if (!t) return NextResponse.json({ error: "Missing token" }, { status: 400 });

  // Primær: accept_family_invite(token)
  let { error } = await supabase.rpc("accept_family_invite", { token: t });

  // Fallback hvis RPC forventer annen param
  if (error) {
    const r2 = await supabase.rpc("accept_family_invite", { p_token: t } as any);
    error = r2.error ?? null;
  }

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ ok: true });
}
