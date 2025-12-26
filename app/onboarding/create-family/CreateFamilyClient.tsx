"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

export default function CreateFamilyClient() {
  const router = useRouter();
  const sp = useSearchParams();
  const familyName = useMemo(() => (sp.get("familyName") ?? "Familie").trim(), [sp]);

  const [msg, setMsg] = useState("Oppretter familie…");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const r = await fetch("/api/onboarding/create-family", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ familyName }),
      });
      const j = await r.json().catch(() => ({}));

      if (!r.ok) {
        setErr(j?.error ?? "Kunne ikke opprette familie.");
        return;
      }

      setMsg("Ferdig! Sender deg videre…");
      router.replace("/admin");
    })();
  }, [familyName, router]);

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
      <div style={{ width: "100%", maxWidth: 560, border: "1px solid #333", borderRadius: 12, padding: 16 }}>
        <h1 style={{ marginTop: 0 }}>Onboarding</h1>
        {err ? <p style={{ color: "#fecaca" }}>{err}</p> : <p style={{ opacity: 0.9 }}>{msg}</p>}
      </div>
    </div>
  );
}
