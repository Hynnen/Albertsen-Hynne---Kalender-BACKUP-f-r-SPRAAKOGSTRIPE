// app/auth/confirm/page.tsx
// Klient-side side som håndterer ALLE Supabase auth-redirecter.
//
// Støttede flows:
//  - PKCE flow (?code=):      supabaseBrowser auto-detekterer og bytter koden under init
//                             (detectSessionInUrl: true). Vi lytter på INITIAL_SESSION.
//  - Implicit flow (#access_token=): samme auto-deteksjon som PKCE.
//  - token_hash flow (?token_hash= + ?type=): håndteres eksplisitt med verifyOtp().
//
// VIKTIG: vi kaller IKKE exchangeCodeForSession() manuelt — klienten kaller det selv
// under initialisering. Et manuelt kall etterpå vil feile fordi verifier-cookien
// allerede er fjernet etter første forsøk.
"use client";

import { useEffect } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function AuthConfirmPage() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const next = params.get("next") ?? "/";
    const code = params.get("code");
    const tokenHash = params.get("token_hash");
    const type = params.get("type") ?? "";

    // Les type fra hash-fragment for implicit flow
    const hash = window.location.hash;
    const hashParams = new URLSearchParams(
      hash.startsWith("#") ? hash.slice(1) : hash
    );
    const hashType = hashParams.get("type") ?? "";

    // Destinasjon etter vellykket innlogging
    const effectiveType = type || hashType;
    const dest = effectiveType === "recovery" ? "/reset-password" : next;

    // token_hash flow: må håndteres eksplisitt (ikke auto-detektert av klienten)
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
            window.location.replace(dest);
          }
        });
      return;
    }

    // PKCE (?code=) og implicit (#access_token=):
    // supabaseBrowser auto-detekterer og behandler disse under initialisering.
    // _emitInitialSession() kaller alltid callback etter at initializePromise er ferdig,
    // uansett om vi abonnerer før eller etter initialisering.
    const {
      data: { subscription },
    } = supabaseBrowser.auth.onAuthStateChange((event, session) => {
      if (event === "INITIAL_SESSION") {
        subscription.unsubscribe();
        if (session) {
          window.location.replace(dest);
        } else if (code || hash) {
          // URL hadde auth-parametere men ingen sesjon ble opprettet
          window.location.replace(
            `/login?error=${encodeURIComponent(
              "Innloggingslenken er utløpt eller ble åpnet i feil nettleser. Be om en ny lenke."
            )}`
          );
        } else {
          window.location.replace(
            `/login?error=${encodeURIComponent("Ugyldig innloggingslenke.")}`
          );
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
      <p style={{ opacity: 0.7 }}>Logger inn…</p>
    </div>
  );
}
