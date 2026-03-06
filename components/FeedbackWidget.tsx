"use client";
// components/FeedbackWidget.tsx

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";

type FeedbackType = "bug" | "suggestion" | "help" | "contact";

const ACCENT = "#52b375";
const BG = "#0d1117";
const BG2 = "#161b22";
const BORDER = "#30363d";
const TEXT = "#e6edf3";
const MUTED = "#9ea89f";

const NAV_LINKS = [
  { href: "/", label: "Kalender", icon: "📅" },
  { href: "/shopping", label: "Handleliste & Middag", icon: "🛒" },
  { href: "/ukepenger", label: "Ukepenger", icon: "💰" },
  { href: "/me", label: "Min profil", icon: "👤" },
];

const FEEDBACK_TYPES: { type: FeedbackType; label: string; icon: string }[] = [
  { type: "bug", label: "Feil i appen", icon: "🐛" },
  { type: "suggestion", label: "Forslag til forbedring", icon: "💡" },
  { type: "help", label: "Hjelp / spørsmål", icon: "❓" },
  { type: "contact", label: "Annet", icon: "📬" },
];

export default function FeedbackWidget() {
  const [navOpen, setNavOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [feedbackType, setFeedbackType] = useState<FeedbackType>("bug");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  // MIDLERTIDIG: invitasjonsbug-advarsel — slett linje 43 og 138-172 når alt er ok
  const [showInviteBugWarning, setShowInviteBugWarning] = useState(true);

  const navRef = useRef<HTMLDivElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);

  // Hent brukerens e-post + admin-sjekk via onAuthStateChange
  // INITIAL_SESSION-eventet fyrer etter at sesjonen er ferdig initiert — unngår race condition
  useEffect(() => {
    const { data: { subscription } } = supabaseBrowser.auth.onAuthStateChange((_event, session) => {
      if (session?.user?.email) setEmail(session.user.email);
      if (session?.user) {
        fetch("/api/admin/family").then((r) => { if (r.ok) setIsAdmin(true); }).catch(() => {});
      } else {
        setIsAdmin(false);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  // Lukk nav-dropdown ved klikk utenfor
  useEffect(() => {
    if (!navOpen) return;
    function handleClick(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setNavOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [navOpen]);

  // Lukk feedback-dropdown ved klikk utenfor
  useEffect(() => {
    if (!feedbackOpen) return;
    function handleClick(e: MouseEvent) {
      if (feedbackRef.current && !feedbackRef.current.contains(e.target as Node)) {
        setFeedbackOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [feedbackOpen]);

  // Lyt på event fra landingssiden / andre komponenter
  useEffect(() => {
    function handleOpenFeedback(e: Event) {
      const detail = (e as CustomEvent<{ type?: FeedbackType }>).detail;
      setFeedbackType(detail?.type ?? "contact");
      setNavOpen(false);
      setFeedbackOpen(false);
      openModal(detail?.type ?? "contact");
    }
    document.addEventListener("familio:open-feedback", handleOpenFeedback);
    return () => document.removeEventListener("familio:open-feedback", handleOpenFeedback);
  }, []);

  function openModal(type: FeedbackType = "bug") {
    setFeedbackType(type);
    setSubject("");
    setMessage("");
    setError(null);
    setSent(false);
    setNavOpen(false);
    setFeedbackOpen(false);
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim()) return;
    setBusy(true);
    setError(null);

    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: feedbackType,
        subject: subject.trim() || null,
        message: message.trim(),
        email: email.trim() || null,
        page_url: window.location.href,
      }),
    });

    setBusy(false);
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setError(j?.error ?? "Noe gikk galt. Prøv igjen.");
    } else {
      setSent(true);
    }
  }

  const inputStyle: React.CSSProperties = {
    width: "100%",
    background: BG,
    color: TEXT,
    border: `1px solid ${BORDER}`,
    padding: "8px 10px",
    borderRadius: 8,
    fontSize: 14,
    boxSizing: "border-box",
    fontFamily: "system-ui",
  };

  const dropdownItemStyle: React.CSSProperties = {
    display: "flex", alignItems: "center", gap: 10,
    width: "100%", padding: "8px 14px",
    background: "none", border: "none", color: TEXT,
    fontSize: 14, cursor: "pointer", textAlign: "left",
  };

  return (
    <>
      {/* MIDLERTIDIG: invitasjonsbug-advarsel for admins — slett denne blokken når alt er ok */}
      {isAdmin && showInviteBugWarning && (
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          zIndex: 999,
          background: "#422006",
          borderBottom: "1px solid #854d0e",
          display: "none",
          alignItems: "center",
          gap: 10,
          padding: "10px 16px",
          fontSize: 13,
          lineHeight: 1.5,
          color: "#fef3c7",
        }}>
          <span style={{ fontSize: 16, flexShrink: 0 }}>⚠️</span>
          <span style={{ flex: 1 }}>
            <strong>Handling kreves:</strong> 
          </span>
          <button
            type="button"
            onClick={() => setShowInviteBugWarning(false)}
            style={{
              background: "none", border: "none", color: "#fef3c7",
              cursor: "pointer", fontSize: 18, lineHeight: 1,
              opacity: 0.8, padding: "0 4px", flexShrink: 0,
            }}
            title="Lukk"
          >
            ✕
          </button>
        </div>
      )}

      {/* ── Nav-knapp (nede til høyre) ── */}
      <div
        ref={navRef}
        style={{
          position: "fixed",
          bottom: 22,
          right: 18,
          zIndex: 900,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          gap: 8,
        }}
      >
        {navOpen && (
          <div
            style={{
              background: BG2,
              border: `1px solid ${BORDER}`,
              borderRadius: 12,
              padding: "6px 0",
              minWidth: 220,
              boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
              animation: "famFadeUp 0.15s ease-out",
            }}
          >
            <div style={{ padding: "4px 12px 2px", fontSize: 11, color: MUTED, textTransform: "uppercase", letterSpacing: 1 }}>
              Navigasjon
            </div>
            {[...NAV_LINKS, ...(isAdmin ? [{ href: "/admin", label: "Admin", icon: "🔧" }] : [])].map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setNavOpen(false)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "8px 14px",
                  color: TEXT,
                  textDecoration: "none",
                  fontSize: 14,
                  transition: "background 0.1s",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "#21262d")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                <span style={{ width: 20, textAlign: "center" }}>{l.icon}</span>
                {l.label}
              </Link>
            ))}

          </div>
        )}

        <button
          onClick={() => { setNavOpen((v) => !v); setFeedbackOpen(false); }}
          title="Navigasjon"
          style={{
            width: 46,
            height: 46,
            borderRadius: 999,
            background: navOpen ? "#3d8f5b" : ACCENT,
            border: "none",
            color: "#fff",
            fontSize: 20,
            cursor: "pointer",
            boxShadow: "0 4px 16px rgba(82,179,117,0.35)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            transition: "background 0.15s, transform 0.15s",
            transform: navOpen ? "rotate(90deg)" : "rotate(0deg)",
          }}
        >
          {navOpen ? "×" : "☰"}
        </button>
      </div>

      {/* ── Feedback-knapp (nede til venstre) ── */}
      <div
        ref={feedbackRef}
        style={{
          position: "fixed",
          bottom: 22,
          left: 18,
          zIndex: 900,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          gap: 8,
        }}
      >
        {feedbackOpen && (
          <div
            style={{
              background: BG2,
              border: `1px solid ${BORDER}`,
              borderRadius: 12,
              padding: "6px 0",
              minWidth: 200,
              boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
              animation: "famFadeUp 0.15s ease-out",
            }}
          >
            <button
              onClick={() => {
                setFeedbackOpen(false);
                document.dispatchEvent(new CustomEvent("familio:open-howto"));
              }}
              style={dropdownItemStyle}
              onMouseEnter={(e) => (e.currentTarget.style.background = "#21262d")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            >
              <span style={{ width: 20, textAlign: "center" }}>🎬</span>
              Kom-i-gang-videoer
            </button>
            <button
              onClick={() => { setFeedbackOpen(false); setAboutOpen(true); }}
              style={dropdownItemStyle}
              onMouseEnter={(e) => (e.currentTarget.style.background = "#21262d")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            >
              <span style={{ width: 20, textAlign: "center" }}>ℹ️</span>
              Om appen
            </button>
            <div style={{ borderTop: `1px solid ${BORDER}`, margin: "6px 0" }} />
            <button
              onClick={() => openModal("bug")}
              style={dropdownItemStyle}
              onMouseEnter={(e) => (e.currentTarget.style.background = "#21262d")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            >
              <span style={{ width: 20, textAlign: "center" }}>🐛</span>
              Rapporter feil
            </button>
            <button
              onClick={() => openModal("suggestion")}
              style={dropdownItemStyle}
              onMouseEnter={(e) => (e.currentTarget.style.background = "#21262d")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            >
              <span style={{ width: 20, textAlign: "center" }}>💬</span>
              Hjelp & tilbakemelding
            </button>
          </div>
        )}

        <button
          onClick={() => { setFeedbackOpen((v) => !v); setNavOpen(false); }}
          title="Hjelp"
          style={{
            width: 46,
            height: 46,
            borderRadius: 999,
            background: feedbackOpen ? "#2d3748" : "#1a1f2b",
            border: `1px solid ${BORDER}`,
            color: TEXT,
            fontSize: 20,
            cursor: "pointer",
            boxShadow: "0 4px 16px rgba(0,0,0,0.3)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            transition: "background 0.15s",
          }}
        >
          ?
        </button>
      </div>

      {/* ── Modal ── */}
      {modalOpen && (
        <div
          style={{
            position: "fixed", inset: 0,
            background: "rgba(0,0,0,0.7)",
            display: "flex", alignItems: "center", justifyContent: "center",
            zIndex: 1000, padding: 16,
            animation: "famFadeIn 0.15s ease-out",
          }}
          onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}
        >
          <div
            style={{
              background: BG2,
              border: `1px solid ${BORDER}`,
              borderRadius: 14,
              padding: "24px 20px",
              width: "100%",
              maxWidth: 460,
              maxHeight: "90vh",
              overflowY: "auto",
              boxSizing: "border-box",
              animation: "famScaleIn 0.18s ease-out",
            }}
          >
            {sent ? (
              <div style={{ textAlign: "center", padding: "24px 0" }}>
                <div style={{ fontSize: 40, marginBottom: 12 }}>🎉</div>
                <h2 style={{ margin: "0 0 8px", fontSize: 20 }}>Takk!</h2>
                <p style={{ color: MUTED, margin: "0 0 20px", fontSize: 14, lineHeight: 1.6 }}>
                  Vi har mottatt tilbakemeldingen din og ser på den så snart som mulig.
                </p>
                <button
                  onClick={closeModal}
                  style={{
                    background: ACCENT, color: "#fff", border: "none",
                    borderRadius: 8, padding: "10px 24px", fontSize: 14,
                    fontWeight: 600, cursor: "pointer",
                  }}
                >
                  Lukk
                </button>
              </div>
            ) : (
              <form onSubmit={submit}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Send tilbakemelding</h2>
                  <button
                    type="button"
                    onClick={closeModal}
                    style={{ background: "none", border: "none", color: MUTED, fontSize: 22, cursor: "pointer", lineHeight: 1 }}
                  >
                    ×
                  </button>
                </div>

                {/* Type-valg */}
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
                  {FEEDBACK_TYPES.map((ft) => (
                    <button
                      key={ft.type}
                      type="button"
                      onClick={() => setFeedbackType(ft.type)}
                      style={{
                        padding: "6px 12px",
                        borderRadius: 8,
                        border: `1px solid ${feedbackType === ft.type ? ACCENT : BORDER}`,
                        background: feedbackType === ft.type ? "rgba(82,179,117,0.12)" : "transparent",
                        color: feedbackType === ft.type ? ACCENT : MUTED,
                        fontSize: 13,
                        cursor: "pointer",
                        fontWeight: feedbackType === ft.type ? 600 : 400,
                        display: "flex",
                        alignItems: "center",
                        gap: 5,
                      }}
                    >
                      {ft.icon} {ft.label}
                    </button>
                  ))}
                </div>

                {/* Emne */}
                <label style={{ display: "block", marginBottom: 12 }}>
                  <span style={{ fontSize: 13, color: MUTED, display: "block", marginBottom: 4 }}>Emne (valgfritt)</span>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={
                      feedbackType === "bug" ? "Hva skjer?" :
                      feedbackType === "suggestion" ? "Kort oppsummering" :
                      "Hva gjelder det?"
                    }
                    style={inputStyle}
                  />
                </label>

                {/* Beskrivelse */}
                <label style={{ display: "block", marginBottom: 12 }}>
                  <span style={{ fontSize: 13, color: MUTED, display: "block", marginBottom: 4 }}>Beskrivelse *</span>
                  <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    required
                    rows={4}
                    placeholder={
                      feedbackType === "bug" ? "Beskriv feilen. Hva gjorde du? Hva forventet du at skulle skje?" :
                      feedbackType === "suggestion" ? "Beskriv forslaget ditt…" :
                      feedbackType === "help" ? "Hva lurer du på?" :
                      "Skriv meldingen din her…"
                    }
                    style={{ ...inputStyle, resize: "vertical", minHeight: 100 }}
                  />
                </label>

                {/* E-post */}
                <label style={{ display: "block", marginBottom: 16 }}>
                  <span style={{ fontSize: 13, color: MUTED, display: "block", marginBottom: 4 }}>E-post (for svar)</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="din@epost.no"
                    style={inputStyle}
                  />
                </label>

                {error && (
                  <div style={{
                    marginBottom: 12, padding: "8px 12px", borderRadius: 8,
                    background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)",
                    color: "#fca5a5", fontSize: 13,
                  }}>
                    {error}
                  </div>
                )}

                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="submit"
                    disabled={busy || !message.trim()}
                    style={{
                      flex: 1, background: ACCENT, color: "#fff", border: "none",
                      borderRadius: 8, padding: "10px 16px", fontSize: 14,
                      fontWeight: 600, cursor: busy ? "wait" : "pointer",
                      opacity: busy || !message.trim() ? 0.6 : 1,
                    }}
                  >
                    {busy ? "Sender…" : "Send"}
                  </button>
                  <button
                    type="button"
                    onClick={closeModal}
                    style={{
                      background: "none", border: `1px solid ${BORDER}`,
                      borderRadius: 8, padding: "10px 16px", fontSize: 14,
                      color: MUTED, cursor: "pointer",
                    }}
                  >
                    Avbryt
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ── Om appen-modal ── */}
      {aboutOpen && (
        <div
          style={{
            position: "fixed", inset: 0,
            background: "rgba(0,0,0,0.7)",
            display: "flex", alignItems: "center", justifyContent: "center",
            zIndex: 1000, padding: 16,
            animation: "famFadeIn 0.15s ease-out",
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setAboutOpen(false); }}
        >
          <div
            style={{
              background: BG2,
              border: `1px solid ${BORDER}`,
              borderRadius: 14,
              padding: "28px 24px",
              width: "100%",
              maxWidth: 380,
              boxSizing: "border-box",
              animation: "famScaleIn 0.18s ease-out",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: 48, marginBottom: 12 }}>👨‍👩‍👧‍👦</div>
            <h2 style={{ margin: "0 0 4px", fontSize: 22, fontWeight: 700, color: TEXT }}>Familio</h2>
            <p style={{ margin: "0 0 20px", fontSize: 13, color: MUTED }}>Familieplanlegger for hverdagen</p>
            <div style={{
              background: BG,
              border: `1px solid ${BORDER}`,
              borderRadius: 10,
              padding: "14px 16px",
              textAlign: "left",
              marginBottom: 20,
              fontSize: 13,
              lineHeight: 1.7,
              color: MUTED,
            }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Kalender</span>
                <span style={{ color: TEXT }}>📅</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Handleliste & Middag</span>
                <span style={{ color: TEXT }}>🛒</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Ukepenger & oppgaver</span>
                <span style={{ color: TEXT }}>💰</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Matlager</span>
                <span style={{ color: TEXT }}>📦</span>
              </div>
            </div>
            <p style={{ margin: "0 0 20px", fontSize: 12, color: MUTED, lineHeight: 1.6 }}>
              Laget med ❤️ for norske familier.
            </p>
            <button
              onClick={() => setAboutOpen(false)}
              style={{
                background: ACCENT, color: "#fff", border: "none",
                borderRadius: 8, padding: "10px 28px", fontSize: 14,
                fontWeight: 600, cursor: "pointer",
              }}
            >
              Lukk
            </button>
          </div>
        </div>
      )}

      {/* Animasjoner */}
      <style>{`
        @keyframes famFadeUp {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes famFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes famScaleIn {
          from { opacity: 0; transform: scale(0.94); }
          to { opacity: 1; transform: scale(1); }
        }
      `}</style>
    </>
  );
}
