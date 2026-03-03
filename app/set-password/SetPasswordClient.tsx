// app/set-password/SetPasswordClient.tsx
"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function SetPasswordClient() {
  const sp = useSearchParams();

  const token = useMemo(() => (sp.get("token") ?? "").trim(), [sp]);

  const [pw1, setPw1] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);

    if (!pw1 || pw1.length < 8) return setErr("Passord må være minst 8 tegn.");
    if (pw1 !== pw2) return setErr("Passordene er ikke like.");
    if (!token) return setErr("Mangler invite-token.");

    setBusy(true);

    // 1) Create/update user via admin API (no existing session required)
    const claimRes = await fetch("/api/invites/claim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password: pw1 }),
    });

    const claimJson = await claimRes.json().catch(() => ({}));

    if (!claimRes.ok) {
      setBusy(false);
      return setErr(claimJson?.error ?? "Noe gikk galt. Prøv igjen.");
    }

    // 2) Sign in with the new password to establish a session
    const { error: signInErr } = await supabaseBrowser.auth.signInWithPassword({
      email: claimJson.email,
      password: pw1,
    });

    if (signInErr) {
      setBusy(false);
      return setErr("Passord satt, men kunne ikke logge inn: " + signInErr.message);
    }

    // 3) Accept the family invite (uses the session we just created)
    await fetch("/api/invites/accept", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });

    // 4) Full reload so middleware sees the new session
    window.location.replace("/");
  }

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
      <div style={{ width: "100%", maxWidth: 520, border: "1px solid #30363d", borderRadius: 12, padding: 16 }}>
        <h1 style={{ marginTop: 0 }}>Sett passord</h1>
        <p style={{ opacity: 0.8, marginTop: 6 }}>
          Velkommen! Velg et passord så du kan logge inn senere med e-post og passord.
        </p>

        {err && (
          <div style={{ margin: "12px 0", padding: 12, border: "1px solid #ef4444", borderRadius: 10 }}>
            {err}
          </div>
        )}

        <form onSubmit={submit} style={{ display: "grid", gap: 10 }}>
          <label style={{ display: "grid", gap: 6 }}>
            Nytt passord
            <input
              type="password"
              value={pw1}
              onChange={(e) => setPw1(e.target.value)}
              autoComplete="new-password"
              style={{ padding: 10 }}
            />
          </label>

          <label style={{ display: "grid", gap: 6 }}>
            Gjenta passord
            <input
              type="password"
              value={pw2}
              onChange={(e) => setPw2(e.target.value)}
              autoComplete="new-password"
              style={{ padding: 10 }}
            />
          </label>

          <button type="submit" disabled={busy} style={{ padding: 10 }}>
            {busy ? "Lagrer…" : "Sett passord og bli med"}
          </button>
        </form>
      </div>
    </div>
  );
}
