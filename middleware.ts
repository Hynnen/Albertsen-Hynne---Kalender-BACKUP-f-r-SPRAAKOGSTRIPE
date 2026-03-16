// middleware.ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { effectiveStatus, isBlocked, type SubRow } from "@/lib/subscription";

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  // ✅ Public routes som aldri skal auth-redirigeres (hindrer redirect-loop)
  const isAuthRoute =
    pathname.startsWith("/login") ||
    pathname.startsWith("/signup") ||
    pathname.startsWith("/auth/callback") ||
    pathname.startsWith("/auth/confirm") ||
    pathname.startsWith("/reset-password") ||
    pathname.startsWith("/set-password") ||
    pathname.startsWith("/onboarding") ||
    pathname.startsWith("/landing") ||
    pathname.startsWith("/om") ||
    pathname.startsWith("/priser") ||
    pathname.startsWith("/salgsbetingelser");

  const isInviteRoute = pathname.startsWith("/accept-invite");

  // Public API-ruter som ikke krever innlogging
  const isPublicApi =
    pathname === "/api/auth/lookup-username" ||
    pathname.startsWith("/api/auth/") ||
    pathname === "/api/feedback" ||
    pathname === "/api/invites/validate" ||
    pathname === "/api/invites/claim" ||
    pathname === "/api/billing/webhook" ||
    pathname === "/api/billing/callback";

  const isApiRoute = pathname.startsWith("/api") && !isPublicApi;
  const isAdminRoute = pathname.startsWith("/admin");
  const isBillingRoute = pathname.startsWith("/billing");
  const isSuperadminRoute = pathname.startsWith("/superadmin");

  // Next internals
  const isNextInternal =
    pathname.startsWith("/_next") || pathname === "/favicon.ico";

  if (isNextInternal) return NextResponse.next();

  // Viktig: response må kunne oppdateres i setAll() for å refreshe tokens korrekt
  let response = NextResponse.next({ request: req });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return req.cookies.getAll();
        },
        setAll(cookiesToSet) {
          // Oppdater request-cookies så downstream handlers ser de nye tokenene
          cookiesToSet.forEach(({ name, value }) => req.cookies.set(name, value));
          // Lag ny response med oppdatert request, og sett cookies på den
          response = NextResponse.next({ request: req });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();

  // ✅ Ikke innlogget:
  if (!user) {
    // API => 401 (som før)
    if (isApiRoute) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Tillat /login, /signup, /accept-invite og public API-ruter uten redirect
    if (isAuthRoute || isInviteRoute || isPublicApi) {
      return response;
    }

    // Redirect til landing hvis man prøver å nå rot-siden
    if (pathname === "/") {
      return NextResponse.redirect(new URL("/landing", req.url));
    }

    // Redirect til login for alle andre beskyttede sider, med redirect tilbake
    const url = new URL("/login", req.url);
    const redirectTo = `${pathname}${search ?? ""}`;
    url.searchParams.set("redirect", redirectTo.startsWith("/login") ? "/" : redirectTo);

    return NextResponse.redirect(url);
  }

  // ✅ Innlogget: superadmin-gate for /superadmin
  if (isSuperadminRoute) {
    const saEmail = process.env.SUPERADMIN_EMAIL ?? "";
    if (!saEmail || user.email !== saEmail) {
      return NextResponse.redirect(new URL("/", req.url));
    }
  }

  // ✅ Innlogget: admin-gate for /admin
  if (isAdminRoute) {
    try {
      const { data: membership, error } = await supabase
        .from("family_members")
        .select("role")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .limit(1)
        .maybeSingle();

      if (error || !membership) {
        return NextResponse.redirect(new URL("/", req.url));
      }
    } catch {
      return NextResponse.redirect(new URL("/", req.url));
    }
  }

  // ✅ Innlogget: abonnements-sjekk for app-sider (ikke /billing selv, ikke API, ikke public)
  const isAppPage = !isApiRoute && !isAuthRoute && !isInviteRoute && !isPublicApi && !isBillingRoute;
  if (isAppPage) {
    try {
      const { data: membership } = await supabase
        .from("family_members")
        .select("family_id")
        .eq("user_id", user.id)
        .limit(1)
        .maybeSingle();

      if (membership?.family_id) {
        const { data: sub } = await supabase
          .from("family_subscriptions")
          .select("status, grace_period_end, current_period_end")
          .eq("family_id", membership.family_id)
          .maybeSingle();

        if (isBlocked(effectiveStatus(sub as SubRow | null))) {
          return NextResponse.redirect(new URL("/billing", req.url));
        }
      }
    } catch {
      // Ikke blokker bruker ved DB-feil — fail open for tilgjengelighet
    }
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
