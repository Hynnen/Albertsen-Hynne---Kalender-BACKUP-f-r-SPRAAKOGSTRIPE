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

  // OTP-flyt (magic link)
  const [pendingOtp, setPendingOtp] = useState(false);
  const [otpValue, setOtpValue] = useState("");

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
        shouldCreateUser: false,
      },
    });

    setBusy(false);
    if (error) return setError(error.message);

    setInfo("Klikk lenken i e-posten – eller lim inn engangskoden fra e-posten under.");
    setPendingOtp(true);
  }

  async function onSubmitOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const normEmail = email.replace(/\s+/g, "").trim().toLowerCase();
    const { error } = await supabaseBrowser.auth.verifyOtp({
      email: normEmail,
      token: otpValue.trim(),
      type: "magiclink",
    });
    setBusy(false);
    if (error) return setError("Ugyldig kode. Prøv igjen eller be om ny lenke.");
    router.replace(redirectTo);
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

    const origin = window.location.origin;
    const redirect = `${origin}/auth/confirm?next=${encodeURIComponent("/reset-password")}`;

    const { error } = await supabaseBrowser.auth.resetPasswordForEmail(normEmail, {
      redirectTo: redirect,
    });

    setBusy(false);
    if (error) return setError(error.message);

    setInfo("Vi har sendt en e-post for å tilbakestille passordet ditt.");
  }

  function switchMode(m: Mode) {
    setMode(m);
    setError(null);
    setInfo(null);
    setPendingOtp(false);
    setOtpValue("");
  }

  const formOnSubmit =
    pendingOtp ? onSubmitOtp :
    mode === "password" ? onLoginPassword :
    mode === "username" ? onLoginUsername :
    onSendMagicLink;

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

        {/* Mode switch — skjul når OTP-input vises */}
        {!pendingOtp && (
          <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => switchMode("password")}
              disabled={busy}
              style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid #333", opacity: mode === "password" ? 1 : 0.7 }}
            >
              Passord
            </button>
            <button
              type="button"
              onClick={() => switchMode("username")}
              disabled={busy}
              style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid #333", opacity: mode === "username" ? 1 : 0.7 }}
            >
              Brukernavn
            </button>
            <button
              type="button"
              onClick={() => switchMode("magic")}
              disabled={busy}
              style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid #333", opacity: mode === "magic" ? 1 : 0.7 }}
            >
              Magic link (e-post)
            </button>
          </div>
        )}

        {/* Vanlige felter — skjult når OTP-input vises */}
        {!pendingOtp && (
          <>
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
          </>
        )}

        {/* OTP-input — vises etter at magic link er sendt */}
        {pendingOtp && (
          <>
            {info && (
              <div style={{ marginBottom: 16, color: "#bbf7d0", fontSize: 14, lineHeight: 1.6 }}>
                {info}
              </div>
            )}
            <label style={{ display: "block", marginBottom: 14 }}>
              <span style={{ fontSize: 13, opacity: 0.7 }}>Engangskode fra e-posten</span>
              <input
                type="text"
                value={otpValue}
                onChange={(e) => setOtpValue(e.target.value)}
                placeholder="Lim inn koden her"
                required
                autoComplete="one-time-code"
                inputMode="numeric"
                autoFocus
                style={{
                  display: "block",
                  width: "100%",
                  padding: "12px 10px",
                  marginTop: 10,
                  boxSizing: "border-box",
                  letterSpacing: "0.18em",
                  fontSize: 22,
                  textAlign: "center",
                  borderRadius: 8,
                  border: "1px solid #30363d",
                  background: "#0d1117",
                  color: "#e6edf3",
                }}
              />
            </label>
          </>
        )}

        {displayError && <div style={{ marginBottom: 10, color: "#fecaca" }}>{displayError}</div>}
        {!pendingOtp && info && <div style={{ marginBottom: 10, color: "#bbf7d0" }}>{info}</div>}
        {pendingOtp && error && <div style={{ marginBottom: 10, color: "#fecaca" }}>{error}</div>}

        <button type="submit" disabled={busy} style={{ width: "100%", padding: 10 }}>
          {busy
            ? pendingOtp ? "Bekrefter…" : mode === "magic" ? "Sender…" : "Logger inn..."
            : pendingOtp ? "Bekreft og logg inn"
            : mode === "magic" ? "Send magic link" : "Logg inn"}
        </button>

        {/* Tilbake-knapp når OTP vises */}
        {pendingOtp && (
          <button
            type="button"
            onClick={() => { setPendingOtp(false); setOtpValue(""); setError(null); setInfo(null); }}
            style={{
              width: "100%", padding: 8, marginTop: 8,
              border: "1px solid #333", borderRadius: 8,
              opacity: 0.7, background: "none", cursor: "pointer",
              color: "inherit",
            }}
          >
            ← Tilbake
          </button>
        )}

        {/* Extra actions */}
        {!pendingOtp && (mode === "password" || mode === "magic") && (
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

            <Link href="/signup" style={{ textDecoration: "underline", opacity: 0.9 }}>
              Opprett konto
            </Link>
          </div>
        )}
      </form>
    </div>
  );
}
