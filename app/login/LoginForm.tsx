// app/login/LoginForm.tsx
"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

type Mode = "password" | "magic";

export default function LoginForm({ redirectTo }: { redirectTo: string }) {
  const router = useRouter();

  const [mode, setMode] = useState<Mode>("password");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const emailRedirectTo = useMemo(() => {
    if (typeof window === "undefined") return "";
    const origin = window.location.origin;
    const next = redirectTo?.startsWith("/") ? redirectTo : "/";
    return `${origin}/auth/callback?next=${encodeURIComponent(next)}`;
  }, [redirectTo]);

  async function onLoginPassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);

    const { error } = await supabaseBrowser.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setBusy(false);
    if (error) return setError(error.message);

    router.replace(redirectTo);
  }

  async function onSendMagicLink(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);

    const normEmail = email.replace(/\s+/g, "").trim().toLowerCase();

    const { error } = await supabaseBrowser.auth.signInWithOtp({
      email: normEmail,
      options: {
        emailRedirectTo,
        shouldCreateUser: false, // login: ikke opprett nye brukere her
      },
    });

    setBusy(false);
    if (error) return setError(error.message);

    setInfo("Sjekk e-posten din – vi har sendt en innloggingslenke.");
  }

  async function onForgotPassword() {
    setBusy(true);
    setError(null);
    setInfo(null);

    const normEmail = email.replace(/\s+/g, "").trim().toLowerCase();
    if (!normEmail) {
      setBusy(false);
      setError("Skriv inn e-post først.");
      return;
    }

    // Send recovery mail til samme callback (som sender deg videre til /reset-password pga type=recovery)
    const origin = window.location.origin;
    const redirectTo = `${origin}/auth/callback`;

    const { error } = await supabaseBrowser.auth.resetPasswordForEmail(normEmail, {
      redirectTo,
    });

    setBusy(false);
    if (error) return setError(error.message);

    setInfo("Vi har sendt en e-post for å tilbakestille passordet ditt.");
  }

  const formOnSubmit = mode === "password" ? onLoginPassword : onSendMagicLink;

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
      <form
        onSubmit={formOnSubmit}
        style={{
          width: "100%",
          maxWidth: 420,
          border: "1px solid #30363d",
          borderRadius: 12,
          padding: 16,
        }}
      >
        <h1 style={{ marginTop: 0 }}>Logg inn</h1>

        {/* Mode switch */}
        <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => {
              setMode("password");
              setError(null);
              setInfo(null);
            }}
            disabled={busy}
            style={{
              padding: "8px 10px",
              borderRadius: 10,
              border: "1px solid #333",
              opacity: mode === "password" ? 1 : 0.7,
            }}
          >
            Passord
          </button>

          <button
            type="button"
            onClick={() => {
              setMode("magic");
              setPassword("");
              setError(null);
              setInfo(null);
            }}
            disabled={busy}
            style={{
              padding: "8px 10px",
              borderRadius: 10,
              border: "1px solid #333",
              opacity: mode === "magic" ? 1 : 0.7,
            }}
          >
            Magic link (e-post)
          </button>
        </div>

        <label style={{ display: "block", marginBottom: 10 }}>
          E-post
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            style={{ width: "100%", paddingTop: 10, paddingBottom: 10,marginTop: 6 }}
            autoComplete="email"
          />
        </label>

        {mode === "password" && (
          <label style={{ display: "block", marginBottom: 10 }}>
            Passord
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              style={{ width: "100%", paddingTop: 10, paddingBottom: 10, marginTop: 6 }}
              autoComplete="current-password"
            />
          </label>
        )}

        {error && <div style={{ marginBottom: 10, color: "#fecaca" }}>{error}</div>}
        {info && <div style={{ marginBottom: 10, color: "#bbf7d0" }}>{info}</div>}

        <button type="submit" disabled={busy} style={{ width: "100%", padding: 10 }}>
          {busy
            ? mode === "password"
              ? "Logger inn..."
              : "Sender…"
            : mode === "password"
            ? "Logg inn"
            : "Send magic link"}
        </button>

        {/* Extra actions */}
        <div style={{ marginTop: 10, display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={onForgotPassword}
            disabled={busy}
            style={{ padding: 8, border: "1px solid #333", borderRadius: 10 }}
            title="Sender e-post for å sette nytt passord"
          >
            Glemt passord
          </button>

          <a href="/signup" style={{ textDecoration: "underline", opacity: 0.9 }}>
            Opprett konto
          </a>
        </div>
      </form>
    </div>
  );
}
