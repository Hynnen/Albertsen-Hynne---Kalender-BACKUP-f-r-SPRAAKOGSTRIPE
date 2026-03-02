// app/accept-invite/AcceptInviteClient.tsx
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

function parseHashSession(hash: string) {
  const h = hash.startsWith("#") ? hash.slice(1) : hash;
  const sp = new URLSearchParams(h);
  const access_token = sp.get("access_token") ?? "";
  const refresh_token = sp.get("refresh_token") ?? "";
  return access_token && refresh_token ? { access_token, refresh_token } : null;
}

type Phase = "checking" | "need-login" | "accepting" | "ok" | "error";

const card: React.CSSProperties = {
  maxWidth: 520,
  width: "100%",
  border: "1px solid #30363d",
  borderRadius: 12,
  padding: 24,
};

const inputStyle: React.CSSProperties = {
  padding: "10px 12px",
  borderRadius: 8,
  border: "1px solid #30363d",
  background: "#0d1117",
  color: "#e6edf3",
  fontSize: 15,
  width: "100%",
  boxSizing: "border-box",
};

export default function AcceptInviteClient({ token }: { token: string }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("checking");
  const [error, setError] = useState<string | null>(null);

  // Login-skjema (når bruker ikke er innlogget)
  const [loginEmail, setLoginEmail] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpValue, setOtpValue] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  async function doAcceptInvite() {
    setPhase("accepting");
    try {
      const r = await fetch("/api/invites/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ token }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setPhase("error");
        setError(j?.error ?? "Kunne ikke akseptere invitasjon.");
        return;
      }
      setPhase("ok");
      router.replace("/");
    } catch (e: any) {
      setPhase("error");
      setError(e?.message ?? "Noe gikk galt.");
    }
  }

  useEffect(() => {
    if (!token) {
      setPhase("error");
      setError("Mangler token i URL.");
      return;
    }

    async function init() {
      // Håndter implicit hash-session (legacy)
      const sessFromHash = parseHashSession(window.location.hash);
      if (sessFromHash) {
        const { error: setErr } = await supabaseBrowser.auth.setSession(sessFromHash);
        if (setErr) { setPhase("need-login"); return; }
        window.history.replaceState({}, "", `${window.location.pathname}${window.location.search}`);
      } else {
        await supabaseBrowser.auth.getSession();
      }

      const { data } = await supabaseBrowser.auth.getUser();
      if (data?.user) {
        doAcceptInvite();
      } else {
        setPhase("need-login");
      }
    }

    init();
  }, [token]);

  // Send magic link som redirecter tilbake til denne siden
  async function sendMagicLink(e: React.FormEvent) {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError(null);
    const origin = window.location.origin;
    const next = `/accept-invite?token=${token}`;
    const redirectTo = `${origin}/auth/confirm?next=${encodeURIComponent(next)}`;
    const { error: otpError } = await supabaseBrowser.auth.signInWithOtp({
      email: loginEmail,
      options: { emailRedirectTo: redirectTo, shouldCreateUser: true },
    });
    setLoginBusy(false);
    if (otpError) { setLoginError(otpError.message); return; }
    setOtpSent(true);
  }

  // Lim inn OTP-kode i stedet for å klikke lenken
  async function submitOtp(e: React.FormEvent) {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError(null);
    const { error: otpError } = await supabaseBrowser.auth.verifyOtp({
      email: loginEmail,
      token: otpValue.trim(),
      type: "magiclink",
    });
    setLoginBusy(false);
    if (otpError) {
      setLoginError("Ugyldig kode. Prøv igjen eller klikk lenken i e-posten.");
      return;
    }
    await doAcceptInvite();
  }

  if (phase === "checking" || phase === "accepting") {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
        <div style={card}>
          <h1 style={{ marginTop: 0 }}>Invitasjon</h1>
          <p style={{ opacity: 0.7 }}>
            {phase === "checking" ? "Sjekker invitasjon…" : "Aksepterer invitasjon…"}
          </p>
        </div>
      </div>
    );
  }

  if (phase === "ok") {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
        <div style={card}>
          <h1 style={{ marginTop: 0 }}>Invitasjon akseptert!</h1>
          <p style={{ color: "#86efac" }}>Du er nå med i familien. Sender deg videre…</p>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
        <div style={card}>
          <h1 style={{ marginTop: 0 }}>Invitasjon</h1>
          <p style={{ color: "#fecaca" }}>{error}</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            <button
              onClick={() =>
                router.replace(
                  `/login?redirect=${encodeURIComponent(`/accept-invite?token=${token}`)}`
                )
              }
              style={{ padding: 10 }}
            >
              Gå til innlogging
            </button>
            <button
              onClick={() => { setPhase("need-login"); setError(null); }}
              style={{ padding: 10 }}
            >
              Prøv med e-post
            </button>
          </div>
        </div>
      </div>
    );
  }

  // need-login: vis innebygd magic link-skjema
  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
      <div style={card}>
        <h1 style={{ marginTop: 0 }}>Du er invitert!</h1>
        <p style={{ marginTop: 0, opacity: 0.8, fontSize: 14, lineHeight: 1.6 }}>
          Skriv inn e-postadressen du ble invitert med, så sender vi en innloggingslenke.
          Etter at du logger inn blir du automatisk med i familien.
        </p>

        {!otpSent ? (
          <form onSubmit={sendMagicLink} style={{ display: "grid", gap: 12 }}>
            <label style={{ display: "grid", gap: 6 }}>
              <span style={{ fontSize: 13, opacity: 0.7 }}>E-post</span>
              <input
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                required
                placeholder="din@epost.no"
                autoFocus
                style={inputStyle}
              />
            </label>
            {loginError && <div style={{ color: "#fecaca", fontSize: 14 }}>{loginError}</div>}
            <button type="submit" disabled={loginBusy} style={{ padding: 10 }}>
              {loginBusy ? "Sender…" : "Send innloggingslenke"}
            </button>
          </form>
        ) : (
          <form onSubmit={submitOtp} style={{ display: "grid", gap: 12 }}>
            <div style={{ color: "#bbf7d0", fontSize: 14, lineHeight: 1.6 }}>
              Vi har sendt en lenke til <strong>{loginEmail}</strong>. Klikk på den, eller lim inn
              engangskoden her:
            </div>
            <label style={{ display: "grid", gap: 6 }}>
              <span style={{ fontSize: 13, opacity: 0.7 }}>Engangskode fra e-posten</span>
              <input
                type="text"
                value={otpValue}
                onChange={(e) => setOtpValue(e.target.value)}
                placeholder="123456"
                required
                autoComplete="one-time-code"
                inputMode="numeric"
                autoFocus
                style={{
                  ...inputStyle,
                  fontSize: 22,
                  textAlign: "center",
                  letterSpacing: "0.18em",
                  padding: "12px 10px",
                }}
              />
            </label>
            {loginError && <div style={{ color: "#fecaca", fontSize: 14 }}>{loginError}</div>}
            <button type="submit" disabled={loginBusy} style={{ padding: 10 }}>
              {loginBusy ? "Bekrefter…" : "Bekreft og bli med i familien"}
            </button>
            <button
              type="button"
              onClick={() => { setOtpSent(false); setOtpValue(""); setLoginError(null); }}
              style={{
                padding: 8, border: "1px solid #333", borderRadius: 8,
                background: "none", color: "inherit", cursor: "pointer", opacity: 0.7,
              }}
            >
              ← Tilbake
            </button>
          </form>
        )}

        <div style={{ marginTop: 16, paddingTop: 12, borderTop: "1px solid #222", fontSize: 13, opacity: 0.6 }}>
          Har du allerede konto?{" "}
          <a
            href={`/login?redirect=${encodeURIComponent(`/accept-invite?token=${token}`)}`}
            style={{ color: "#52b375", textDecoration: "none" }}
          >
            Logg inn her
          </a>
        </div>
      </div>
    </div>
  );
}
