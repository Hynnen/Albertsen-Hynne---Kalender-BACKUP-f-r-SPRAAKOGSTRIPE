// app/auth/callback/route.ts
// Håndterer PKCE code-flyt og token_hash-flyt fra Supabase magic link / OAuth.
// Bruker getAll/setAll (krav i @supabase/ssr v0.5+).
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const origin = req.nextUrl.origin;

  const code = searchParams.get("code");
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const next = searchParams.get("next") ?? "/";

  const redirectUrl = type === "recovery" ? "/reset-password" : next;

  // Opprett redirect-responsen først slik at auth-cookies kan settes på den
  const res = NextResponse.redirect(new URL(redirectUrl, origin));

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        // Les ALLE cookies fra innkommende request (inkl. PKCE-verifikator)
        getAll: () => req.cookies.getAll(),
        // Sett cookies direkte på redirect-responsen
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value, options }) =>
            res.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // PKCE code-flyt (Supabase sender ?code=... i e-postlenken)
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return NextResponse.redirect(
        new URL(`/login?error=${encodeURIComponent(error.message)}`, origin)
      );
    }
    return res;
  }

  // token_hash-flyt (eldre Supabase-konfigurasjon)
  if (token_hash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash,
      type: type as "magiclink" | "signup" | "invite" | "recovery" | "email_change",
    });
    if (error) {
      return NextResponse.redirect(
        new URL(`/login?error=${encodeURIComponent(error.message)}`, origin)
      );
    }
    return res;
  }

  // Ingen kjent parameter — send til login
  return NextResponse.redirect(new URL("/login", origin));
}
