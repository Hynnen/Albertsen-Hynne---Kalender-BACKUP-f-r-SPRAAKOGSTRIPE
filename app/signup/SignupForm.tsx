// app/signup/SignupForm.tsx
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

type Mode = "invite" | "create_admin";
type Method = "password" | "magic";

function normEmail(v: string) {
  return v.replace(/\s+/g, "").trim().toLowerCase();
}

function safeFamilyName(v: string) {
  const s = v.trim().slice(0, 60);
  return s || "Familie";
}

const UUID_PATTERN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function extractToken(input: string): string {
  // Match inviteToken=UUID or token=UUID — requires strict UUID format (8-4-4-4-12)
  // so Supabase hash-tokens (non-UUID format) are not accidentally matched
  const m = input.match(/(?:inviteToken|token)=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
  if (m) return m[1];
  // Bare UUID
  const trimmed = input.trim();
  if (trimmed.length === 36 && UUID_PATTERN.test(trimmed)) return trimmed;
  return "";
}

export default function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [mode, setMode] = useState<Mode>("create_admin");
  const [method, setMethod] = useState<Method>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [familyName, setFamilyName] = useState("Familie");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // OTP-flyt (create_admin)
  const [pendingOtp, setPendingOtp] = useState(false);
  const [otpType, setOtpType] = useState<"signup" | "magiclink">("signup");
  const [otpValue, setOtpValue] = useState("");

  // Invite-modus
  const [inviteInput, setInviteInput] = useState("");
  const [inviteToken, setInviteToken] = useState("");
  const [inviteEmail, setInviteEmail] = useState<string | null>(null);
  const [inviteValid, setInviteValid] = useState(false);
  const [inviteValidating, setInviteValidating] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auto-fill invite token from URL param ?inviteToken=UUID (shared by admin)
  useEffect(() => {
    const param = searchParams.get("inviteToken");
    if (param) {
      setMode("invite");
      setInviteInput(param);
    }
  }, []);

  useEffect(() => {
    if (mode !== "invite") return;
    const token = extractToken(inviteInput);
    setInviteToken(token);
    setInviteValid(false);
    setInviteEmail(null);
    setInviteError(null);
    if (!token) return;

    if (debounceRef.current) clearTimeout(debounceRef.current);
    setInviteValidating(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const r = await fetch(`/api/invites/validate?token=${token}`);
        const j = await r.json();
        if (j.valid) {
          setInviteValid(true);
          setInviteEmail(j.email);
        } else {
          setInviteError(j.error ?? "Ugyldig invitasjon");
        }
      } catch {
        setInviteError("Kunne ikke validere invitasjonen");
      } finally {
        setInviteValidating(false);
      }
    }, 500);
  }, [inviteInput, mode]);

  const nextPath = useMemo(
    () =>
      mode === "create_admin"
        ? `/onboarding/create-family?familyName=${encodeURIComponent(safeFamilyName(familyName))}`
        : `/`,
    [mode, familyName]
  );

  const emailRedirectTo = useMemo(() => {
    if (typeof window === "undefined") return "";
    return `${window.location.origin}/auth/confirm?next=${encodeURIComponent(nextPath)}`;
  }, [nextPath]);

  function reset() {
    setError(null);
    setInfo(null);
  }

  // ---- Invite submit ----
  async function submitInvite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!inviteValid || !inviteEmail) return setError("Valider invitasjonen først.");
    if (password.length < 8) return setError("Passord må være minst 8 tegn.");
    if (password !== password2) return setError("Passordene er ikke like.");

    setBusy(true);
    try {
      const claimRes = await fetch("/api/invites/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: inviteToken, password }),
      });
      const claimJson = await claimRes.json();
      if (!claimRes.ok) {
        setError(claimJson.error ?? "Noe gikk galt.");
        setBusy(false);
        return;
      }

      const { error: signInErr } = await supabaseBrowser.auth.signInWithPassword({
        email: inviteEmail,
        password,
      });
      if (signInErr) {
        setError("Konto opprettet, men innlogging feilet: " + signInErr.message);
        setBusy(false);
        return;
      }

      await fetch("/api/invites/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ token: inviteToken }),
      });

      router.replace("/");
    } catch (e: any) {
      setError(e?.message ?? "Noe gikk galt.");
      setBusy(false);
    }
  }

  // ---- Passord-oppretting (create_admin) ----
  async function submitPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const epost = normEmail(email);
    if (!epost) return setError("Skriv inn e-post.");
    if (password.length < 8) return setError("Passord må være minst 8 tegn.");
    if (password !== password2) return setError("Passordene er ikke like.");

    setBusy(true);
    const { data, error: signUpError } = await supabaseBrowser.auth.signUp({
      email: epost,
      password,
      options: { emailRedirectTo },
    });
    setBusy(false);

    if (signUpError) return setError(signUpError.message);

    if (data.session) {
      router.replace(nextPath);
    } else {
      setInfo("Konto opprettet! Klikk bekreftelseslenken i e-posten – eller lim inn engangskoden fra e-posten under.");
      setOtpType("signup");
      setPendingOtp(true);
    }
  }

  // ---- Magic link (create_admin) ----
  async function submitMagic(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const epost = normEmail(email);
    if (!epost) return setError("Skriv inn e-post.");

    setBusy(true);
    const { error: otpError } = await supabaseBrowser.auth.signInWithOtp({
      email: epost,
      options: {
        emailRedirectTo,
        shouldCreateUser: true,
      },
    });
    setBusy(false);

    if (otpError) return setError(otpError.message);
    setInfo("Klikk lenken i e-posten – eller lim inn engangskoden fra e-posten under.");
    setOtpType("magiclink");
    setPendingOtp(true);
  }

  // ---- OTP-bekreftelse ----
  async function submitOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: otpError } = await supabaseBrowser.auth.verifyOtp({
      email: normEmail(email),
      token: otpValue.trim(),
      type: otpType,
    });
    setBusy(false);
    if (otpError) return setError("Ugyldig kode. Prøv igjen eller klikk lenken i e-posten.");
    router.replace(nextPath);
  }

  const onCreateAdminSubmit = method === "password" ? submitPassword : submitMagic;

  const fieldStyle: React.CSSProperties = {
    display: "block",
    width: "100%",
    padding: "10px",
    marginTop: 6,
    boxSizing: "border-box",
  };

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
      <form
        onSubmit={pendingOtp ? submitOtp : mode === "invite" ? submitInvite : onCreateAdminSubmit}
        style={{ width: "100%", maxWidth: 520, border: "1px solid #30363d", borderRadius: 12, padding: 16 }}
      >
        {pendingOtp ? (
          <>
            <h1 style={{ marginTop: 0 }}>Bekreft konto</h1>

            {info && (
              <div style={{ marginBottom: 16, color: "#bbf7d0", fontSize: 14, lineHeight: 1.6 }}>
                {info}
              </div>
            )}

            {error && <div style={{ marginBottom: 10, color: "#fecaca" }}>{error}</div>}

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
                  ...fieldStyle,
                  letterSpacing: "0.18em",
                  fontSize: 22,
                  textAlign: "center",
                  borderRadius: 8,
                  border: "1px solid #30363d",
                  background: "#0d1117",
                  color: "#e6edf3",
                  marginTop: 10,
                }}
              />
            </label>

            <button type="submit" disabled={busy} style={{ width: "100%", padding: 10 }}>
              {busy ? "Bekrefter…" : "Bekreft og logg inn"}
            </button>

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
          </>
        ) : (
          <>
            <h1 style={{ marginTop: 0 }}>Opprett konto</h1>

            {/* Kontotype */}
            <div style={{ marginBottom: 18 }}>
              <div style={{ fontSize: 13, opacity: 0.7, marginBottom: 8 }}>Hva vil du gjøre?</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => { setMode("create_admin"); reset(); }}
                  style={{
                    padding: "12px 16px",
                    border: `2px solid ${mode === "create_admin" ? "#52b375" : "#30363d"}`,
                    borderRadius: 10,
                    background: mode === "create_admin" ? "rgba(82,179,117,0.08)" : "transparent",
                    cursor: "pointer",
                    textAlign: "left",
                    color: "inherit",
                  }}
                >
                  <div style={{ fontWeight: 700, marginBottom: 3, fontSize: 15 }}>🏠 Opprett ny familie</div>
                  <div style={{ fontSize: 13, opacity: 0.7, lineHeight: 1.4 }}>
                    Jeg er den første i familien som registrerer seg og vil invitere resten
                  </div>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => { setMode("invite"); reset(); }}
                  style={{
                    padding: "12px 16px",
                    border: `2px solid ${mode === "invite" ? "#52b375" : "#30363d"}`,
                    borderRadius: 10,
                    background: mode === "invite" ? "rgba(82,179,117,0.08)" : "transparent",
                    cursor: "pointer",
                    textAlign: "left",
                    color: "inherit",
                  }}
                >
                  <div style={{ fontWeight: 700, marginBottom: 3, fontSize: 15 }}>✉️ Jeg har fått en invitasjon</div>
                  <div style={{ fontSize: 13, opacity: 0.7, lineHeight: 1.4 }}>
                    Noen i familien min har sendt meg en invitasjonslenke
                  </div>
                </button>
              </div>
            </div>

            {/* Invite-modus */}
            {mode === "invite" ? (
              <>
                <label style={{ display: "block", marginBottom: 10 }}>
                  <span style={{ fontSize: 13, opacity: 0.7 }}>Invitasjonslenke fra administrator</span>
                  <input
                    value={inviteInput}
                    onChange={(e) => setInviteInput(e.target.value)}
                    placeholder="Lim inn lenken admin delte (ikke lenken fra e-posten)"
                    autoFocus
                    style={{ ...fieldStyle, marginTop: 6 }}
                  />
                  {inviteValidating && (
                    <span style={{ fontSize: 12, opacity: 0.6, marginTop: 4, display: "block" }}>
                      Validerer…
                    </span>
                  )}
                  {!inviteValidating && inviteValid && inviteEmail && (
                    <span style={{ fontSize: 12, color: "#86efac", marginTop: 4, display: "block" }}>
                      ✓ Invitasjon funnet for {inviteEmail}
                    </span>
                  )}
                  {!inviteValidating && inviteError && (
                    <span style={{ fontSize: 12, color: "#fca5a5", marginTop: 4, display: "block" }}>
                      {inviteError}
                    </span>
                  )}
                </label>

                {inviteValid && (
                  <>
                    <label style={{ display: "block", marginBottom: 10 }}>
                      E-post
                      <input
                        type="email"
                        value={inviteEmail ?? ""}
                        readOnly
                        style={{ ...fieldStyle, opacity: 0.6, cursor: "not-allowed" }}
                      />
                    </label>
                    <label style={{ display: "block", marginBottom: 10 }}>
                      Passord
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        autoComplete="new-password"
                        minLength={8}
                        placeholder="Minst 8 tegn"
                        style={fieldStyle}
                      />
                    </label>
                    <label style={{ display: "block", marginBottom: 10 }}>
                      Gjenta passord
                      <input
                        type="password"
                        value={password2}
                        onChange={(e) => setPassword2(e.target.value)}
                        required
                        autoComplete="new-password"
                        placeholder="Samme passord igjen"
                        style={fieldStyle}
                      />
                    </label>
                  </>
                )}
              </>
            ) : (
              <>
                {/* Innloggingsmetode (kun create_admin) */}
                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 13, opacity: 0.7, marginBottom: 6 }}>Innloggingsmetode</div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => { setMethod("password"); reset(); }}
                      style={{ padding: "8px 12px", border: "1px solid #333", borderRadius: 10, opacity: method === "password" ? 1 : 0.6, fontWeight: method === "password" ? 700 : 400 }}
                    >
                      Passord
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => { setMethod("magic"); setPassword(""); setPassword2(""); reset(); }}
                      style={{ padding: "8px 12px", border: "1px solid #333", borderRadius: 10, opacity: method === "magic" ? 1 : 0.6, fontWeight: method === "magic" ? 700 : 400 }}
                    >
                      Magic link (e-post)
                    </button>
                  </div>
                </div>

                {/* Familienavn (kun admin) */}
                <label style={{ display: "block", marginBottom: 10 }}>
                  Familienavn
                  <input
                    value={familyName}
                    onChange={(e) => setFamilyName(e.target.value)}
                    style={{ display: "block", width: "100%", padding: "10px", marginTop: 6, boxSizing: "border-box" }}
                  />
                </label>

                {/* E-post */}
                <label style={{ display: "block", marginBottom: 10 }}>
                  E-post
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    style={{ display: "block", width: "100%", padding: "10px", marginTop: 6, boxSizing: "border-box" }}
                  />
                </label>

                {/* Passord-felter (create_admin passord) */}
                {method === "password" && (
                  <>
                    <label style={{ display: "block", marginBottom: 10 }}>
                      Passord
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        autoComplete="new-password"
                        minLength={8}
                        placeholder="Minst 8 tegn"
                        style={{ display: "block", width: "100%", padding: "10px", marginTop: 6, boxSizing: "border-box" }}
                      />
                    </label>
                    <label style={{ display: "block", marginBottom: 10 }}>
                      Gjenta passord
                      <input
                        type="password"
                        value={password2}
                        onChange={(e) => setPassword2(e.target.value)}
                        required
                        autoComplete="new-password"
                        placeholder="Samme passord igjen"
                        style={{ display: "block", width: "100%", padding: "10px", marginTop: 6, boxSizing: "border-box" }}
                      />
                    </label>
                  </>
                )}
              </>
            )}

            {error && <div style={{ marginBottom: 10, color: "#fecaca" }}>{error}</div>}
            {info && <div style={{ marginBottom: 10, color: "#bbf7d0" }}>{info}</div>}

            <button
              type="submit"
              disabled={busy || (mode === "invite" && !inviteValid)}
              style={{ width: "100%", padding: 10 }}
            >
              {busy
                ? mode === "invite"
                  ? "Oppretter konto…"
                  : method === "password" ? "Oppretter konto…" : "Sender…"
                : mode === "invite"
                  ? "Opprett konto og bli med i familien"
                  : method === "password" ? "Opprett konto" : "Send innloggingslenke"}
            </button>

            {mode === "create_admin" && method === "password" && (
              <p style={{ marginTop: 10, fontSize: 13, opacity: 0.7 }}>
                Hvis e-postbekreftelse er aktivert sender Supabase en bekreftelseslenke. Klikk den, så kan du logge inn med passordet ditt.
              </p>
            )}

            <div style={{ marginTop: 12 }}>
              <Link href="/login" style={{ textDecoration: "underline", opacity: 0.9 }}>
                Har du konto? Logg inn
              </Link>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
