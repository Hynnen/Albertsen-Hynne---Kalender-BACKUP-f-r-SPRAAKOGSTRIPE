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

export default function AcceptInviteClient({ token }: { token: string }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("checking");
  const [error, setError] = useState<string | null>(null);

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
          <a
            href={`/login?redirect=${encodeURIComponent(`/accept-invite?token=${token}`)}`}
            style={{
              display: "inline-block",
              padding: "10px 16px",
              background: "#1f2937",
              border: "1px solid #30363d",
              borderRadius: 8,
              color: "inherit",
              textDecoration: "none",
              marginTop: 8,
            }}
          >
            Gå til innlogging
          </a>
        </div>
      </div>
    );
  }

  // need-login: ikke innlogget, send til login
  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
      <div style={card}>
        <h1 style={{ marginTop: 0 }}>Du er invitert!</h1>
        <p style={{ marginTop: 0, opacity: 0.8, fontSize: 14, lineHeight: 1.6 }}>
          For å akseptere invitasjonen må du logge inn med kontoen som er tilknyttet denne invitasjonen.
        </p>
        <a
          href={`/login?redirect=${encodeURIComponent(`/accept-invite?token=${token}`)}`}
          style={{
            display: "block",
            padding: 10,
            textAlign: "center",
            background: "#1f2937",
            border: "1px solid #30363d",
            borderRadius: 8,
            color: "inherit",
            textDecoration: "none",
            marginBottom: 12,
          }}
        >
          Logg inn
        </a>
        <div style={{ fontSize: 13, opacity: 0.6 }}>
          Har du ikke konto?{" "}
          <a href="/signup" style={{ color: "#52b375", textDecoration: "none" }}>
            Opprett konto
          </a>
        </div>
      </div>
    </div>
  );
}
