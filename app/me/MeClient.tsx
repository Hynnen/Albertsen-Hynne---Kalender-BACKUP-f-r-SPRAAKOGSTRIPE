"use client";

import { useEffect, useState } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default function MeClient() {
  const [email, setEmail] = useState<string>("");
  const [displayName, setDisplayName] = useState("");
  const [pw1, setPw1] = useState("");
  const [pw2, setPw2] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const sb = createSupabaseServerClient();
      const { data } = await sb.auth.getUser();
      setEmail(data.user?.email ?? "");

      if (data.user?.id) {
        const { data: prof } = await sb
          .from("profiles")
          .select("display_name")
          .eq("user_id", data.user.id)
          .maybeSingle();

        setDisplayName((prof?.display_name ?? "").toString());
      }
    })();
  }, []);

  async function saveName() {
    setErr(null); setMsg(null);
    setBusy(true);
    const r = await fetch("/api/me/update-name", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName }),
    });
    const j = await r.json().catch(() => ({}));
    setBusy(false);

    if (!r.ok) return setErr(j?.error ?? "Kunne ikke lagre navn.");
    setMsg("Navn lagret.");
  }

  async function savePassword() {
    setErr(null); setMsg(null);

    if (!pw1 || pw1.length < 8) return setErr("Passord må være minst 8 tegn.");
    if (pw1 !== pw2) return setErr("Passordene er ikke like.");

    setBusy(true);
    const r = await fetch("/api/auth/update-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: pw1 }),
    });
    const j = await r.json().catch(() => ({}));
    setBusy(false);

    if (!r.ok) return setErr(j?.error ?? "Kunne ikke oppdatere passord.");
    setMsg("Passord oppdatert.");
    setPw1(""); setPw2("");
  }

  return (
    <div style={{ minHeight: "100vh", padding: 16, display: "grid", placeItems: "start center" }}>
      <div style={{ width: "100%", maxWidth: 560, border: "1px solid #30363d", borderRadius: 12, padding: 16 }}>
        <h1 style={{ marginTop: 0 }}>Min side</h1>
        <p style={{ opacity: 0.8, marginTop: 6 }}>Innlogget som: <b>{email || "—"}</b></p>

        {err && <div style={{ margin: "12px 0", padding: 12, border: "1px solid #ef4444", borderRadius: 10 }}>{err}</div>}
        {msg && <div style={{ margin: "12px 0", padding: 12, border: "1px solid #22c55e", borderRadius: 10 }}>{msg}</div>}

        <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
          <h2 style={{ margin: "8px 0 0" }}>Profil</h2>
          <label style={{ display: "grid", gap: 6 }}>
            Navn
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} style={{ padding: 10 }} />
          </label>
          <button onClick={saveName} disabled={busy} style={{ padding: 10 }}>Lagre navn</button>

          <h2 style={{ margin: "16px 0 0" }}>Passord</h2>
          <label style={{ display: "grid", gap: 6 }}>
            Nytt passord
            <input type="password" value={pw1} onChange={(e) => setPw1(e.target.value)} style={{ padding: 10 }} />
          </label>
          <label style={{ display: "grid", gap: 6 }}>
            Gjenta passord
            <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} style={{ padding: 10 }} />
          </label>
          <button onClick={savePassword} disabled={busy} style={{ padding: 10 }}>Oppdater passord</button>
        </div>
      </div>
    </div>
  );
}
