// app/login/LoginForm.tsx
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

type Mode = "password" | "magic" | "username";

export default function LoginForm({ redirectTo, authError }: { redirectTo: string; authError?: string | null }) {
  const router = useRouter();

  const [mode, setMode] = useState<Mode>("password");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [usernamePassword, setUsernamePassword] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const displayError = error ?? (authError ? "Innloggingslenken er utløpt, ugyldig eller ble åpnet i feil nettleser. Send en ny lenke." : null);

  const emailRedirectTo = useMemo(() => {
    if (typeof window === "undefined") return "";
    const origin = window.location.origin;
    const next = redirectTo?.startsWith("/") ? redirectTo : "/";
    return `${origin}/auth/confirm?next=${encodeURIComponent(next)}`;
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

  async function onLoginUsername(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);

    // Slå opp intern e-post fra brukernavn (strip eventuell @ i starten)
    const cleanUsername = username.trim().replace(/^@+/, "").toLowerCase();
    const res = await fetch(
      `/api/auth/lookup-username?username=${encodeURIComponent(cleanUsername)}`
    );

    if (!res.ok) {
      setBusy(false);
      setError("Ukjent brukernavn");
      return;
    }

    const { email: internalEmail } = await res.json();

    const { error } = await supabaseBrowser.auth.signInWithPassword({
      email: internalEmail,
      password: usernamePassword,
    });

    setBusy(false);
    if (error) return setError("Feil brukernavn eller passord");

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

    setInfo("Sjekk e-posten din \u2013 vi har sendt en innloggingslenke.");
  }

  async function onForgotPassword() {
    setBusy(true);
    setError(null);
    setInfo(null);

    const normEmail = email.replace(/\s+/g, "").trim().toLowerCase();
    if (!normEmail) {
      setBusy(false);
      setError("Skriv inn e-post f\u00f8rst.");
      return;
    }

    // Send recovery mail til /auth/confirm som håndterer klient-side exchange og sender til /reset-password
    const origin = window.location.origin;
    const redirectTo = `${origin}/auth/confirm?next=${encodeURIComponent("/reset-password")}`;

    const { error } = await supabaseBrowser.auth.resetPasswordForEmail(normEmail, {
      redirectTo,
    });

    setBusy(false);
    if (error) return setError(error.message);

    setInfo("Vi har sendt en e-post for \u00e5 tilbakestille passordet ditt.");
  }

  function switchMode(m: Mode) {
    setMode(m);
    setError(null);
    setInfo(null);
  }

  const formOnSubmit =
    mode === "password" ? onLoginPassword : mode === "username" ? onLoginUsername : onSendMagicLink;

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
            onClick={() => switchMode("password")}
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
            onClick={() => switchMode("username")}
            disabled={busy}
            style={{
              padding: "8px 10px",
              borderRadius: 10,
              border: "1px solid #333",
              opacity: mode === "username" ? 1 : 0.7,
            }}
          >
            Brukernavn
          </button>

          <button
            type="button"
            onClick={() => switchMode("magic")}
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

        {/* E-post + passord */}
        {(mode === "password" || mode === "magic") && (
          <label style={{ display: "block", marginBottom: 10 }}>
            E-post
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              style={{ width: "100%", paddingTop: 10, paddingBottom: 10, marginTop: 6 }}
              autoComplete="email"
            />
          </label>
        )}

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

        {/* Brukernavn + passord */}
        {mode === "username" && (
          <>
            <label style={{ display: "block", marginBottom: 10 }}>
              Brukernavn
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_-]/g, "").toLowerCase())}
                required
                placeholder="ditt brukernavn"
                style={{ width: "100%", paddingTop: 10, paddingBottom: 10, marginTop: 6 }}
                autoComplete="username"
                autoCapitalize="none"
              />
            </label>
            <label style={{ display: "block", marginBottom: 10 }}>
              Passord
              <input
                type="password"
                value={usernamePassword}
                onChange={(e) => setUsernamePassword(e.target.value)}
                required
                style={{ width: "100%", paddingTop: 10, paddingBottom: 10, marginTop: 6 }}
                autoComplete="current-password"
              />
            </label>
          </>
        )}

        {displayError && <div style={{ marginBottom: 10, color: "#fecaca" }}>{displayError}</div>}
        {info && <div style={{ marginBottom: 10, color: "#bbf7d0" }}>{info}</div>}

        <button type="submit" disabled={busy} style={{ width: "100%", padding: 10 }}>
          {busy
            ? mode === "magic"
              ? "Sender\u2026"
              : "Logger inn..."
            : mode === "magic"
            ? "Send magic link"
            : "Logg inn"}
        </button>

        {/* Extra actions */}
        {(mode === "password" || mode === "magic") && (
          <div style={{ marginTop: 10, display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={onForgotPassword}
              disabled={busy}
              style={{ padding: 8, border: "1px solid #333", borderRadius: 10 }}
              title="Sender e-post for \u00e5 sette nytt passord"
            >
              Glemt passord
            </button>

            <Link href="/signup" style={{ textDecoration: "underline", opacity: 0.9 }}>
              Opprett konto
            </Link>
          </div>
        )}
      </form>
    </div>
  );
}
