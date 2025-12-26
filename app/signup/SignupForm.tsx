// app/signup/SignupForm.tsx
"use client";

import { useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

type Mode = "invite" | "create_admin";

function normEmail(v: string) {
  return v.replace(/\s+/g, "").trim().toLowerCase();
}

function safeFamilyName(v: string) {
  const s = v.trim().slice(0, 60);
  return s || "Familie";
}

export default function SignupForm() {
  const [mode, setMode] = useState<Mode>("invite");
  const [email, setEmail] = useState("");
  const [familyName, setFamilyName] = useState("Familie");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const emailRedirectTo = useMemo(() => {
    if (typeof window === "undefined") return "";

    const origin = window.location.origin;

    // Etter magic link-login:
    // - invite: send til / (brukeren klikker uansett accept-invite-lenke fra admin når de blir invitert)
    // - create_admin: send til onboarding som oppretter familie
    const next =
      mode === "create_admin"
        ? `/onboarding/create-family?familyName=${encodeURIComponent(safeFamilyName(familyName))}`
        : `/`;

    return `${origin}/auth/callback?next=${encodeURIComponent(next)}`;
  }, [mode, familyName]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);

    const epost = normEmail(email);
    if (!epost) {
      setBusy(false);
      setError("Skriv inn e-post.");
      return;
    }

    const { error } = await supabaseBrowser.auth.signInWithOtp({
      email: epost,
      options: {
        emailRedirectTo,
        shouldCreateUser: true, // viktig for signup
      },
    });

    setBusy(false);
    if (error) return setError(error.message);

    setInfo("Sjekk e-posten din – vi har sendt en lenke for å fullføre.");
  }

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
      <form
        onSubmit={submit}
        style={{ width: "100%", maxWidth: 520, border: "1px solid #30363d", borderRadius: 12, padding: 16 }}
      >
        <h1 style={{ marginTop: 0 }}>Opprett konto</h1>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          <button
            type="button"
            disabled={busy}
            onClick={() => { setMode("invite"); setError(null); setInfo(null); }}
            style={{ padding: 8, border: "1px solid #333", borderRadius: 10, opacity: mode === "invite" ? 1 : 0.7 }}
          >
            Jeg har invitasjon
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => { setMode("create_admin"); setError(null); setInfo(null); }}
            style={{ padding: 8, border: "1px solid #333", borderRadius: 10, opacity: mode === "create_admin" ? 1 : 0.7 }}
          >
            Opprett ny familie (admin)
          </button>
        </div>

        <label style={{ display: "block", marginBottom: 10 }}>
          E-post
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            style={{ width: "100%", paddingTop: 10, paddingBottom: 10, marginTop: 6 }}
          />
        </label>

        {mode === "create_admin" && (
          <label style={{ display: "block", marginBottom: 10 }}>
            Familienavn
            <input
              value={familyName}
              onChange={(e) => setFamilyName(e.target.value)}
              style={{ width: "100%", paddingTop: 10, paddingBottom: 10, marginTop: 6 }}
            />
          </label>
        )}

        {error && <div style={{ marginBottom: 10, color: "#fecaca" }}>{error}</div>}
        {info && <div style={{ marginBottom: 10, color: "#bbf7d0" }}>{info}</div>}

        <button type="submit" disabled={busy} style={{ width: "100%", padding: 10 }}>
          {busy ? "Sender…" : "Send lenke"}
        </button>

        <div style={{ marginTop: 10 }}>
          <a href="/login" style={{ textDecoration: "underline", opacity: 0.9 }}>
            Har du konto? Logg inn
          </a>
        </div>
      </form>
    </div>
  );
}
