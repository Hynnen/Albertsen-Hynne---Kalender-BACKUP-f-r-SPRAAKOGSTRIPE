"use client";
// components/HowtoModal.tsx

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

// ── Konfigurer videoer her ─────────────────────────────────────────────────
// Erstatt "LEGG_INN_VIDEO_ID" med riktig YouTube-video-ID.
// Video-ID er den 11-tegns koden etter "v=" i YouTube-URLen,
// f.eks. https://www.youtube.com/watch?v=dQw4w9WgXcQ → "dQw4w9WgXcQ"
const VIDEOS: { title: string; videoId: string }[] = [
  // { title: "Kom i gang", videoId: "LEGG_INN_VIDEO_ID" },
];
// ──────────────────────────────────────────────────────────────────────────

// Kilde til sannhet er DB-kolonnen `howto_seen` i `profiles`.
// localStorage brukes som rask cache (aldri vis igjen).
// sessionStorage brukes for "lukket denne sesjonen uten å merke som sett".
const LS_KEY = "familio_welcome_v1";
const SS_KEY = "familio_howto_dismissed";

// Disse stiene får IKKE auto-vist modal
const SKIP_PATHS = ["/signup", "/login", "/auth", "/landing", "/onboarding"];

const BG2 = "#161b22";
const BG3 = "#1f2937";
const BORDER = "#30363d";
const TEXT = "#e6edf3";
const MUTED = "#9ea89f";
const ACCENT = "#52b375";

export default function HowtoModal() {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [dontShowAgain, setDontShowAgain] = useState(true);
  const pathname = usePathname();

  // Auto-vis ved første besøk
  useEffect(() => {
    if (SKIP_PATHS.some((p) => pathname.startsWith(p))) return;

    // Rask cache: localStorage → aldri vis igjen
    if (localStorage.getItem(LS_KEY)) return;

    // Session-sjekk: lukket denne sesjonen uten å merke som sett
    if (sessionStorage.getItem(SS_KEY)) return;

    // Hent status fra DB
    fetch("/api/me/howto-seen")
      .then((r) => r.json())
      .then((j) => {
        if (j.seen) {
          // DB sier sett — cache lokalt
          localStorage.setItem(LS_KEY, "1");
        } else {
          setTimeout(() => setOpen(true), 900);
        }
      })
      .catch(() => {
        // Fallback: vis modal (bruker er sannsynligvis innlogget)
        setTimeout(() => setOpen(true), 900);
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Åpnes via custom event fra FeedbackWidget
  useEffect(() => {
    function handle() {
      setActiveIdx(0);
      setDontShowAgain(true);
      setOpen(true);
    }
    document.addEventListener("familio:open-howto", handle);
    return () => document.removeEventListener("familio:open-howto", handle);
  }, []);

  // permanent=true + dontShowAgain: lagre i DB + localStorage → aldri vis igjen
  // ellers: lagre i sessionStorage → ikke vis resten av sesjonen
  function close(permanent: boolean) {
    if (permanent && dontShowAgain) {
      localStorage.setItem(LS_KEY, "1");
      fetch("/api/me/howto-seen", { method: "POST" }).catch(() => {});
    } else {
      sessionStorage.setItem(SS_KEY, "1");
    }
    setOpen(false);
  }

  const validVideos = VIDEOS.filter((v) => v.videoId !== "LEGG_INN_VIDEO_ID");
  const hasVideos = validVideos.length > 0;
  const activeVideo = validVideos[activeIdx] ?? null;

  if (!open) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.75)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1100,
        padding: 16,
        animation: "famFadeIn 0.18s ease-out",
      }}
      onClick={(e) => { if (e.target === e.currentTarget) close(false); }}
    >
      <div
        style={{
          background: BG2,
          border: `1px solid ${BORDER}`,
          borderRadius: 16,
          width: "100%",
          maxWidth: 640,
          maxHeight: "90vh",
          overflowY: "auto",
          boxSizing: "border-box",
          animation: "famScaleIn 0.2s ease-out",
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", padding: "20px 20px 0" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: TEXT }}>
              Kom i gang med Familio 👋
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: MUTED }}>
              Her vil det komme videoer som viser hvordan du bruker de viktigste funksjonene i Familio.
            </p>
          </div>
          <button
            onClick={() => close(false)}
            style={{ background: "none", border: "none", color: MUTED, fontSize: 24, cursor: "pointer", lineHeight: 1, padding: "0 0 0 12px", flexShrink: 0 }}
          >
            ×
          </button>
        </div>

        <div style={{ padding: "16px 20px 20px" }}>
          {!hasVideos ? (
            <div style={{ textAlign: "center", padding: "40px 0", color: MUTED }}>
              <div style={{ fontSize: 32, marginBottom: 12 }}>🎬</div>
              <p style={{ margin: 0, fontSize: 14 }}>Videoer kommer snart!</p>
            </div>
          ) : (
            <>
              {/* Video-tabs (kun hvis mer enn én video) */}
              {validVideos.length > 1 && (
                <div
                  style={{
                    display: "flex",
                    gap: 6,
                    overflowX: "auto",
                    paddingBottom: 8,
                    marginBottom: 12,
                    scrollbarWidth: "none",
                  }}
                >
                  {validVideos.map((v, i) => (
                    <button
                      key={i}
                      onClick={() => setActiveIdx(i)}
                      style={{
                        padding: "6px 12px",
                        borderRadius: 8,
                        border: `1px solid ${i === activeIdx ? ACCENT : BORDER}`,
                        background: i === activeIdx ? "rgba(82,179,117,0.12)" : "transparent",
                        color: i === activeIdx ? ACCENT : MUTED,
                        fontSize: 13,
                        fontWeight: i === activeIdx ? 600 : 400,
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                        flexShrink: 0,
                      }}
                    >
                      {v.title}
                    </button>
                  ))}
                </div>
              )}

              {/* YouTube embed – 16:9 */}
              {activeVideo && (
                <div
                  style={{
                    position: "relative",
                    paddingBottom: "56.25%",
                    height: 0,
                    borderRadius: 10,
                    overflow: "hidden",
                    background: "#000",
                  }}
                >
                  <iframe
                    key={activeVideo.videoId}
                    src={`https://www.youtube-nocookie.com/embed/${activeVideo.videoId}`}
                    title={activeVideo.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", border: 0 }}
                  />
                </div>
              )}
            </>
          )}

          {/* Footer */}
          <div style={{ marginTop: 16 }}>
            {/* "Ikke vis igjen"-valg */}
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 12,
                cursor: "pointer",
                fontSize: 13,
                color: MUTED,
                userSelect: "none",
                padding: "8px 10px",
                borderRadius: 8,
                background: dontShowAgain ? "rgba(82,179,117,0.06)" : BG3,
                border: `1px solid ${dontShowAgain ? "rgba(82,179,117,0.3)" : BORDER}`,
              }}
            >
              <input
                type="checkbox"
                checked={dontShowAgain}
                onChange={(e) => setDontShowAgain(e.target.checked)}
                style={{ width: 16, height: 16, accentColor: ACCENT, cursor: "pointer" }}
              />
              Ikke vis denne igjen automatisk
            </label>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <p style={{ margin: 0, fontSize: 12, color: MUTED }}>
                Finn videoene igjen via ?-knappen nederst til høyre
              </p>
              <button
                onClick={() => close(true)}
                style={{
                  background: ACCENT,
                  color: "#fff",
                  border: "none",
                  borderRadius: 8,
                  padding: "8px 20px",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                Forstått!
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
