// app/reset-password/ResetPasswordClient.tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function ResetPasswordClient() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);

    const { error } = await supabaseBrowser.auth.updateUser({ password });

    setBusy(false);

    if (error) return setError(error.message);

    setOk(true);
    // etter passord er satt, send til kalender
    setTimeout(() => router.replace("/"), 600);
  }

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
      <form onSubmit={onSubmit} style={{ width: "100%", maxWidth: 420, border: "1px solid #30363d", borderRadius: 12, padding: 16 }}>
        <h1 style={{ marginTop: 0 }}>Sett nytt passord</h1>

        <label style={{ display: "block", marginBottom: 10 }}>
          Nytt passord
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            style={{ width: "100%", padding: 10, marginTop: 6 }}
          />
        </label>

        {error && <div style={{ marginBottom: 10, color: "#fecaca" }}>{error}</div>}
        {ok && <div style={{ marginBottom: 10 }}>Passord oppdatert! Sender deg videre…</div>}

        <button type="submit" disabled={busy} style={{ width: "100%", padding: 10 }}>
          {busy ? "Lagrer…" : "Lagre passord"}
        </button>
      </form>
    </div>
  );
}
