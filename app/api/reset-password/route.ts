import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");

  if (code) {
    const supabase = await createSupabaseServerClient();
    // Exchange code for session (setter cookies)
    await supabase.auth.exchangeCodeForSession(code);
  }

  // Etter recovery/confirm, send til reset-side
  return NextResponse.redirect(new URL("/reset-password", req.url));
}