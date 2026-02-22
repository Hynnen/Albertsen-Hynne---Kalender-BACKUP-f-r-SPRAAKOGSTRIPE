"use client";
// app/auth/callback/page.tsx
// Håndterer både PKCE-flyt (token_hash i query params) og
// hash-basert flyt (#access_token i URL-hash).

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

const spinnerDiv = (
  <div
    style={{
      minHeight: "100vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "system-ui",
      background: "#010409",
      color: "#e6edf3",
      gap: 12,
    }}
  >
    <div
      style={{
        width: 22,
        height: 22,
        borderRadius: 999,
        border: "3px solid #30363d",
        borderTopColor: "#e6edf3",
        animation: "spin 0.8s linear infinite",
      }}
    />
    <span>Sjekker innlogging…</span>
    <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
  </div>
);

function AuthCallbackInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState("Sjekker innlogging…");

  useEffect(() => {
    async function handle() {
      const token_hash = searchParams.get("token_hash");
      const type = searchParams.get("type") as
        | "magiclink"
        | "signup"
        | "invite"
        | "recovery"
        | "email_change"
        | null;
      const next = searchParams.get("next") ?? "/";

      // --- PKCE / token_hash-flyt ---
      if (token_hash && type) {
        if (type === "recovery") {
          await supabaseBrowser.auth.verifyOtp({ token_hash, type });
          router.replace("/reset-password");
          return;
        }

        const { error } = await supabaseBrowser.auth.verifyOtp({ token_hash, type });
        if (error) {
          setStatus("Innlogging feilet: " + error.message);
          setTimeout(() => router.replace("/login?error=" + encodeURIComponent(error.message)), 2000);
          return;
        }

        router.replace(next);
        return;
      }

      // --- Hash-basert flyt (#access_token=...) ---
      const hash = typeof window !== "undefined" ? window.location.hash : "";
      if (hash.includes("access_token")) {
        const { data, error } = await supabaseBrowser.auth.getSession();
        if (error || !data.session) {
          setStatus("Innlogging feilet. Prøv igjen.");
          setTimeout(() => router.replace("/login"), 2000);
          return;
        }
        router.replace(next);
        return;
      }

      // --- PKCE code-flyt ---
      const code = searchParams.get("code");
      if (code) {
        const { error } = await supabaseBrowser.auth.exchangeCodeForSession(code);
        if (error) {
          setStatus("Innlogging feilet: " + error.message);
          setTimeout(() => router.replace("/login?error=" + encodeURIComponent(error.message)), 2000);
          return;
        }
        router.replace(next);
        return;
      }

      // Ingenting funnet — send til login
      router.replace("/login");
    }

    handle();
  }, []);

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "system-ui",
        background: "#010409",
        color: "#e6edf3",
        gap: 12,
      }}
    >
      <div
        style={{
          width: 22,
          height: 22,
          borderRadius: 999,
          border: "3px solid #30363d",
          borderTopColor: "#e6edf3",
          animation: "spin 0.8s linear infinite",
        }}
      />
      <span>{status}</span>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

// Suspense er påkrevd av Next.js 14 fordi useSearchParams() brukes
export default function AuthCallbackPage() {
  return (
    <Suspense fallback={spinnerDiv}>
      <AuthCallbackInner />
    </Suspense>
  );
}
