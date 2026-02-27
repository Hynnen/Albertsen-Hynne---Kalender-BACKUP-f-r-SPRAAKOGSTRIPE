// app/auth/confirm/page.tsx
// Klient-side side som håndterer ALLE Supabase auth-redirecter.
// Alt gjøres klient-side slik at PKCE-cookien (lagret av supabaseBrowser)
// er tilgjengelig direkte – ingen server-round-trip nødvendig.
//
// Støttede flows:
//  - PKCE flow: ?code=... → exchangeCodeForSession() direkte i nettleseren
//  - Implicit flow: #access_token + #refresh_token → setSession()
//  - token_hash flow: ?token_hash= + ?type= → verifyOtp()
"use client";

import { useEffect } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

function parseHashTokens(hash: string) {
  const h = hash.startsWith("#") ? hash.slice(1) : hash;
  const sp = new URLSearchParams(h);
  const access_token = sp.get("access_token") ?? "";
  const refresh_token = sp.get("refresh_token") ?? "";
  const type = sp.get("type") ?? "";
  return access_token && refresh_token ? { access_token, refresh_token, type } : null;
}

export default function AuthConfirmPage() {
  useEffect(() => {
    const hash = window.location.hash;
    const params = new URLSearchParams(window.location.search);
    const next = params.get("next") ?? "/";

    // Implicit flow: access_token og refresh_token i URL-fragmentet (#)
    const tokens = parseHashTokens(hash);
    if (tokens) {
      supabaseBrowser.auth
        .setSession({
          access_token: tokens.access_token,
          refresh_token: tokens.refresh_token,
        })
        .then(({ error }) => {
          if (error) {
            window.location.replace(
              `/login?error=${encodeURIComponent(error.message)}`
            );
          } else {
            const dest = tokens.type === "recovery" ? "/reset-password" : next;
            window.location.replace(dest);
          }
        });
      return;
    }

    // PKCE flow: ?code=...
    // Gjøres klient-side slik at PKCE-cookien er tilgjengelig direkte
    const code = params.get("code");
    if (code) {
      supabaseBrowser.auth
        .exchangeCodeForSession(code)
        .then(({ error }) => {
          if (error) {
            // Vanligste årsak: lenken ble åpnet i en annen nettleser enn der du registrerte deg
            window.location.replace(
              `/login?error=${encodeURIComponent(
                "Innloggingslenken kan bare brukes i samme nettleser du brukte da du registrerte deg. Be om en ny lenke."
              )}`
            );
          } else {
            window.location.replace(next);
          }
        });
      return;
    }

    // token_hash flow: ?token_hash= + ?type=
    const tokenHash = params.get("token_hash");
    const type = params.get("type");
    if (tokenHash && type) {
      supabaseBrowser.auth
        .verifyOtp({
          token_hash: tokenHash,
          type: type as
            | "magiclink"
            | "signup"
            | "invite"
            | "recovery"
            | "email_change",
        })
        .then(({ error }) => {
          if (error) {
            window.location.replace(
              `/login?error=${encodeURIComponent(error.message)}`
            );
          } else {
            const dest = type === "recovery" ? "/reset-password" : next;
            window.location.replace(dest);
          }
        });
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
