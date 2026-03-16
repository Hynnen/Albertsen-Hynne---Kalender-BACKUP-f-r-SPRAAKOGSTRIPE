"use client";
// components/FreemiumModal.tsx
// Global oppgrader-modal. Lytter på 'familio:freemium'-event.
// Lagt til i app/layout.tsx – fungerer på alle sider.

import { useEffect, useState } from "react";
import Link from "next/link";
import { FREEMIUM_EVENT, type FreemiumDetail } from "@/lib/freemiumEvent";

export default function FreemiumModal() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | undefined>(undefined);

  useEffect(() => {
    function onFreemium(e: Event) {
      const detail = (e as CustomEvent<FreemiumDetail>).detail;
      setMessage(detail?.message);
      setOpen(true);
    }
    window.addEventListener(FREEMIUM_EVENT, onFreemium);
    return () => window.removeEventListener(FREEMIUM_EVENT, onFreemium);
  }, []);

  if (!open) return null;

  return (
    <div
      onClick={(e) => e.target === e.currentTarget && setOpen(false)}
      style={{
        position: "fixed", inset: 0, zIndex: 9999,
        background: "rgba(0,0,0,0.75)",
        display: "flex", alignItems: "center", justifyContent: "center",
        padding: 16,
      }}
    >
      <div style={{
        background: "#161b22",
        border: "1px solid rgba(82,179,117,0.4)",
        borderRadius: 16,
        padding: "28px 24px",
        width: "100%",
        maxWidth: 400,
        textAlign: "center",
        fontFamily: "system-ui, sans-serif",
      }}>
        {/* Ikon */}
        <div style={{
          width: 52, height: 52,
          background: "rgba(82,179,117,0.12)",
          border: "1px solid rgba(82,179,117,0.3)",
          borderRadius: 999,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 24, margin: "0 auto 16px",
        }}>
          🔒
        </div>

        <h2 style={{ margin: "0 0 10px", fontSize: 18, fontWeight: 800, color: "#e6edf3" }}>
          Premium-funksjon
        </h2>

        <p style={{ margin: "0 0 20px", fontSize: 14, color: "#8b949e", lineHeight: 1.65 }}>
          {message ?? "Denne funksjonen krever betalt abonnement."}
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <Link
            href="/billing"
            onClick={() => setOpen(false)}
            style={{
              display: "block",
              background: "#52b375", color: "#fff",
              textDecoration: "none", fontWeight: 700,
              padding: "11px 0", borderRadius: 8, fontSize: 15,
            }}
          >
            Se abonnementer
          </Link>
          <button
            onClick={() => setOpen(false)}
            style={{
              background: "transparent", color: "#8b949e",
              border: "1px solid #30363d", borderRadius: 8,
              padding: "10px 0", fontSize: 14, cursor: "pointer",
            }}
          >
            Lukk
          </button>
        </div>
      </div>
    </div>
  );
}
