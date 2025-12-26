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

export default function AcceptInviteClient({ token }: { token: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "busy" | "ok" | "err">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;

    async function run() {
      if (!token) {
        setStatus("err");
        setError("Mangler token i URL.");
        return;
      }

      setStatus("busy");
      setError(null);

      try {
        // 1) Hvis vi har tokens i URL-hash, sett session i client
        const sessFromHash = parseHashSession(window.location.hash);
        if (sessFromHash) {
          const { error: setErr } = await supabaseBrowser.auth.setSession(sessFromHash);
          if (setErr) throw setErr;

          // Fjern hash fra URL (så tokens ikke ligger synlig)
          window.history.replaceState({}, "", `${window.location.pathname}${window.location.search}`);
        } else {
          // Trigger en “les session” uansett
          await supabaseBrowser.auth.getSession();
        }

        // 2) Sjekk at vi faktisk er innlogget
        const { data } = await supabaseBrowser.auth.getUser();
        if (!data?.user) {
          setStatus("err");
          setError("Du er ikke innlogget. Åpne invitasjonslenken fra e-posten på nytt.");
          return;
        }

        // 3) Aksepter invitasjonen (server-side route/RPC)
        const r = await fetch("/api/invites/accept", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ token }),
        });

        const j = await r.json().catch(() => ({}));
        if (!alive) return;

        if (!r.ok) {
          setStatus("err");
          setError(j?.error ?? "Kunne ikke akseptere invitasjon.");
          return;
        }

        setStatus("ok");
        router.replace("/");
      } catch (e: any) {
        if (!alive) return;
        setStatus("err");
        setError(e?.message ?? "Noe gikk galt.");
      }
    }

    run();
    return () => {
      alive = false;
    };
  }, [token, router]);

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
      <div style={{ maxWidth: 560, width: "100%", border: "1px solid #333", borderRadius: 12, padding: 16 }}>
        <h1 style={{ marginTop: 0 }}>Godtar invitasjon</h1>

        {status === "busy" && <p>Aksepterer invitasjon…</p>}
        {status === "ok" && <p>Invitasjon akseptert! Sender deg videre…</p>}

        {status === "err" && (
          <>
            <p style={{ color: "#fecaca" }}>{error}</p>
            <button
              onClick={() => router.replace("/login")}
              style={{ padding: 10, marginTop: 8 }}
            >
              Gå til innlogging
            </button>
          </>
        )}
      </div>
    </div>
  );
}
