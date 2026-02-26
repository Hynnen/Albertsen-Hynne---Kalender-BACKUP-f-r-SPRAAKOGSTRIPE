// app/auth/confirm/page.tsx
// Klient-side side som håndterer ALLE Supabase auth-redirecter:
//  - Implicit flow: access_token i URL-fragment (#) — prosesseres direkte her
//  - PKCE flow: code-parameter — videresendes til server-side /auth/callback
//  - token_hash flow: token_hash+type — videresendes til server-side /auth/callback
"use client";

import { useEffect } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

function parseHashTokens(hash: string) {
  const h = hash.startsWith("#") ? hash.slice(1) : hash;
  const sp = new URLSearchParams(h);
  const access_token = sp.get("access_token") ?? "";
  const refresh_token = sp.get("refresh_token") ?? "";
  return access_token && refresh_token ? { access_token, refresh_token } : null;
}

export default function AuthConfirmPage() {
  useEffect(() => {
    const hash = window.location.hash;
    const params = new URLSearchParams(window.location.search);
    const next = params.get("next") ?? "/";

    // Implicit flow: access_token og refresh_token i URL-fragmentet
    const tokens = parseHashTokens(hash);
    if (tokens) {
      supabaseBrowser.auth.setSession(tokens).then(({ error }) => {
        if (error) {
          window.location.replace(
            `/login?error=${encodeURIComponent(error.message)}`
          );
        } else {
          window.location.replace(next);
        }
      });
      return;
    }

    // PKCE eller token_hash flow: send til server-side /auth/callback
    const code = params.get("code");
    const tokenHash = params.get("token_hash");
    const type = params.get("type");

    if (code || (tokenHash && type)) {
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      if (code) callbackUrl.searchParams.set("code", code);
      if (tokenHash) callbackUrl.searchParams.set("token_hash", tokenHash);
      if (type) callbackUrl.searchParams.set("type", type);
      callbackUrl.searchParams.set("next", next);
      // Bruk full reload for å treffe server-side route handler
      window.location.replace(callbackUrl.toString());
      return;
    }

    // Ingen kjente parametere
    window.location.replace(
      `/login?error=${encodeURIComponent("Ugyldig innloggingslenke.")}`
    );
  }, []);

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
      <p style={{ opacity: 0.7 }}>Logger inn…</p>
    </div>
  );
}
