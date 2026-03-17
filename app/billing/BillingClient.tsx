"use client";
// app/billing/BillingClient.tsx

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getActivePlans } from "@/lib/plans";

type SubStatus =
  | "freemium" | "trialing" | "active" | "past_due"
  | "paused" | "cancelled" | "expired" | "gifted";

type BillingInfo = {
  status: SubStatus;
  plan: string;
  trial_ends_at: string | null;
  current_period_end: string | null;
  grace_period_end: string | null;
  cancelled_at: string | null;
  role: string;
  adminName: string | null;
};

type Plan = "monthly" | "biannual" | "annual";

const ACTIVE_PLANS = getActivePlans();

const BG     = "#010409";
const BG2    = "#0d1117";
const BG3    = "#161b22";
const BORDER = "#30363d";
const TEXT   = "#e6edf3";
const MUTED  = "#8b949e";
const ACCENT = "#52b375";
const WARN   = "#d97706";
const DANGER = "#b91c1c";


function formatDate(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("nb-NO", { day: "numeric", month: "long", year: "numeric" });
}

const FREEMIUM_FEATURES = [
  "📅 1 delt familiekalender",
  "👨‍👩‍👧 Opptil 4 familiemedlemmer",
  "🔁 Enkle hendelser (ingen gjentakelse)",
  "🛒 Enkel handleliste (uten kategorier)",
  "🍽️ Middagsplan mandag–fredag inneværende uke",
  "📖 Opptil 5 oppskrifter i middagstips",
  "✅ Opptil 2 oppgaver per uke (ingen gjentakende)",
];
const PAID_FEATURES = [
  "📅 Ubegrenset antall kalendere",
  "👨‍👩‍👧 Ubegrenset antall familiemedlemmer",
  "🔁 Gjentakende hendelser",
  "🛒 Handleliste med kategorier",
  "🍽️ Full middagsplan (alle uker, lørdag og søndag)",
  "📖 Ubegrenset antall oppskrifter",
  "✅ Ubegrenset oppgaver og gjentakende ukepenger",
  "🥫 Matlager med strekkodeskanning",
];

function useSearchParam(key: string) {
  const [val, setVal] = useState<string | null>(null);
  useEffect(() => {
    setVal(new URLSearchParams(window.location.search).get(key));
  }, [key]);
  return val;
}

export default function BillingClient() {
  const [info, setInfo] = useState<BillingInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState<Plan>("annual");
  const [subscribing, setSubscribing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [changingPlan, setChangingPlan] = useState(false);
  const [showChangePlan, setShowChangePlan] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const subscribed = useSearchParam("subscribed");
  const cancelled  = useSearchParam("cancelled");
  const errorParam = useSearchParam("error");

  useEffect(() => {
    fetch("/api/billing/status")
      .then((r) => r.ok ? r.json() : null)
      .then((j) => { if (j) setInfo(j); })
      .finally(() => setLoading(false));
  }, []);

  const s: React.CSSProperties = {
    fontFamily: "system-ui",
    background: BG,
    color: TEXT,
    minHeight: "100vh",
    padding: "24px 16px",
    maxWidth: 500,
    margin: "0 auto",
    boxSizing: "border-box",
  };

  if (loading) {
    return (
      <div style={{ ...s, display: "flex", alignItems: "center", justifyContent: "center", gap: 12 }}>
        <div style={{ width: 20, height: 20, borderRadius: 999, border: "3px solid #30363d", borderTopColor: TEXT, animation: "spin 0.8s linear infinite" }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        Laster…
      </div>
    );
  }

  const status = info?.status ?? "freemium";
  const isAdmin = info?.role === "admin";

  const badge: Record<SubStatus, { label: string; color: string }> = {
    freemium:  { label: "Gratis",             color: MUTED   },
    trialing:  { label: "Prøveperiode",       color: ACCENT  },
    active:    { label: "Aktiv",              color: ACCENT  },
    past_due:  { label: "Betaling forsinket", color: WARN    },
    paused:    { label: "Pauset",             color: WARN    },
    cancelled: { label: "Kansellert",         color: DANGER  },
    expired:   { label: "Utløpt",             color: DANGER  },
    gifted:    { label: "Gratis tilgang",     color: ACCENT  },
  };
  const b = badge[status] ?? badge.freemium;

  // cancelled_at is set as soon as user cancels — even if effectiveStatus still returns "active"
  // because current_period_end is in the future.
  const cancelledWithAccess = !!info?.cancelled_at
    && !!info?.current_period_end
    && new Date(info.current_period_end) > new Date();
  const isBlockedStatus = status === "paused" || status === "expired" ||
    (status === "cancelled" && !cancelledWithAccess);

  const canSubscribe = isAdmin && (status === "freemium" || isBlockedStatus);
  const canCancel = isAdmin && !cancelledWithAccess &&
    (status === "active" || status === "trialing" || status === "past_due");

  async function startSubscription() {
    setSubscribing(true);
    setActionMsg(null);
    try {
      const res = await fetch("/api/billing/create-agreement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: selectedPlan }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionMsg(data.error ?? "Noe gikk galt. Prøv igjen.");
        return;
      }
      // Redirect to Vipps
      window.location.href = data.vippsConfirmationUrl;
    } catch {
      setActionMsg("Klarte ikke å kontakte serveren. Prøv igjen.");
    } finally {
      setSubscribing(false);
    }
  }

  async function changePlan() {
    setChangingPlan(true);
    setActionMsg(null);
    try {
      const res = await fetch("/api/billing/change-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: selectedPlan }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionMsg(data.error ?? "Noe gikk galt. Prøv igjen.");
        return;
      }
      window.location.href = data.vippsConfirmationUrl;
    } catch {
      setActionMsg("Klarte ikke å kontakte serveren. Prøv igjen.");
    } finally {
      setChangingPlan(false);
    }
  }

  async function cancelSubscription() {
    setCancelling(true);
    setActionMsg(null);
    try {
      const res = await fetch("/api/billing/cancel", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setActionMsg(data.error ?? "Noe gikk galt. Prøv igjen.");
      } else {
        setActionMsg("Abonnementet er avsluttet. Du beholder tilgang ut perioden.");
        setCancelConfirm(false);
        // Refresh billing info
        fetch("/api/billing/status").then((r) => r.ok ? r.json() : null).then((j) => { if (j) setInfo(j); });
      }
    } catch {
      setActionMsg("Klarte ikke å kontakte serveren. Prøv igjen.");
    } finally {
      setCancelling(false);
    }
  }

  function BlockedMessage() {
    if (status === "paused") {
      return (
        <div style={{ background: BG3, border: `1px solid ${WARN}40`, borderRadius: 12, padding: 16, marginBottom: 20 }}>
          <div style={{ fontWeight: 700, color: WARN, marginBottom: 6 }}>Abonnementet er satt på pause</div>
          <div style={{ fontSize: 14, color: MUTED }}>
            {isAdmin
              ? "Reaktiver abonnementet via Vipps for å få tilgang igjen."
              : `Kontakt familieadministratoren${info?.adminName ? ` (${info.adminName})` : ""} for å reaktivere.`}
          </div>
        </div>
      );
    }
    if (cancelledWithAccess) {
      return (
        <div style={{ background: BG3, border: `1px solid ${WARN}40`, borderRadius: 12, padding: 16, marginBottom: 20 }}>
          <div style={{ fontWeight: 700, color: WARN, marginBottom: 6 }}>⏳ Abonnementet er kansellert</div>
          <div style={{ fontSize: 14, color: MUTED }}>
            Du beholder full tilgang til <strong>{formatDate(info!.current_period_end!)}</strong>, deretter går kontoen over til gratis-planen.
            {info?.cancelled_at && (
              <div style={{ marginTop: 6, fontSize: 13, color: MUTED }}>
                Kansellert: {formatDate(info.cancelled_at)}
              </div>
            )}
          </div>
        </div>
      );
    }
    if (status === "expired" || status === "cancelled") {
      return (
        <div style={{ background: BG3, border: `1px solid ${DANGER}40`, borderRadius: 12, padding: 16, marginBottom: 20 }}>
          <div style={{ fontWeight: 700, color: DANGER, marginBottom: 6 }}>Abonnementet er ikke aktivt</div>
          <div style={{ fontSize: 14, color: MUTED }}>
            {isAdmin
              ? "Start et nytt abonnement for å få tilbake full tilgang."
              : `Kontakt familieadministratoren${info?.adminName ? ` (${info.adminName})` : ""} for å aktivere abonnement.`}
            {info?.cancelled_at && (
              <div style={{ marginTop: 6, fontSize: 13 }}>
                Kansellert: {formatDate(info.cancelled_at)}
              </div>
            )}
          </div>
        </div>
      );
    }
    return null;
  }

  function GraceWarning() {
    if (status !== "past_due" || !info?.grace_period_end) return null;
    return (
      <div style={{ background: BG3, border: `1px solid ${WARN}40`, borderRadius: 12, padding: 16, marginBottom: 20 }}>
        <div style={{ fontWeight: 700, color: WARN, marginBottom: 6 }}>⚠️ Betaling mislyktes</div>
        <div style={{ fontSize: 14, color: MUTED }}>
          Tilgang beholdes til {formatDate(info.grace_period_end)}.
          Oppdater betalingsinformasjon i Vipps-appen for å unngå stenging.
        </div>
      </div>
    );
  }

  return (
    <div style={s}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24, borderBottom: `1px solid ${BORDER}`, paddingBottom: 16 }}>
        {!isBlockedStatus && (
          <Link href="/" style={{ color: TEXT, textDecoration: "none", fontSize: 20, fontWeight: 700 }}>←</Link>
        )}
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, flex: 1 }}>Abonnement</h1>
        <span style={{
          fontSize: 12, fontWeight: 700, padding: "3px 10px", borderRadius: 999,
          background: `${b.color}22`, color: b.color, border: `1px solid ${b.color}44`,
        }}>
          {b.label}
        </span>
      </div>

      {/* One-time feedback after Vipps redirect */}
      {subscribed === "1" && (
        <div style={{ background: `${ACCENT}18`, border: `1px solid ${ACCENT}44`, borderRadius: 12, padding: 16, marginBottom: 20 }}>
          <div style={{ fontWeight: 700, color: ACCENT, marginBottom: 4 }}>Abonnement aktivert!</div>
          <div style={{ fontSize: 14, color: MUTED }}>Velkommen til Familio. Du har nå 14 dagers gratis prøveperiode.</div>
        </div>
      )}
      {cancelled === "1" && (
        <div style={{ background: BG3, border: `1px solid ${BORDER}`, borderRadius: 12, padding: 16, marginBottom: 20 }}>
          <div style={{ fontSize: 14, color: MUTED }}>Abonnementet ble ikke aktivert. Du kan prøve igjen når du vil.</div>
        </div>
      )}
      {errorParam && errorParam !== "1" && (
        <div style={{ background: BG3, border: `1px solid ${DANGER}40`, borderRadius: 12, padding: 16, marginBottom: 20 }}>
          <div style={{ fontSize: 14, color: DANGER }}>Noe gikk galt ({errorParam}). Prøv igjen eller kontakt support.</div>
        </div>
      )}

      <BlockedMessage />
      <GraceWarning />

      {/* Period info */}
      {(status === "trialing" || status === "active" || status === "past_due" || cancelledWithAccess) && (
        <div style={{ background: BG2, border: `1px solid ${BORDER}`, borderRadius: 12, padding: 16, marginBottom: 20 }}>
          {status === "trialing" && info?.trial_ends_at && (
            <div style={{ fontSize: 14 }}>
              <span style={{ color: MUTED }}>Prøveperiode til: </span>
              <strong>{formatDate(info.trial_ends_at)}</strong>
            </div>
          )}
          {info?.current_period_end && (
            <div style={{ fontSize: 14, marginTop: status === "trialing" ? 6 : 0 }}>
              <span style={{ color: MUTED }}>{cancelledWithAccess ? "Tilgang til: " : "Neste forfall: "}</span>
              <strong>{formatDate(info.current_period_end)}</strong>
            </div>
          )}
          <div style={{ fontSize: 14, marginTop: 6 }}>
            <span style={{ color: MUTED }}>Plan: </span>
            <strong>
              {info?.plan === "monthly" ? "Månedlig"
                : info?.plan === "biannual" ? "Halvårlig"
                : info?.plan === "annual" ? "Årlig"
                : info?.plan === "gifted" ? "Gratis tilgang"
                : "Freemium"}
            </strong>
          </div>
        </div>
      )}

      {/* Feature comparison */}
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>
          {isBlockedStatus ? "Hva du får med abonnement" : status === "freemium" ? "Oppgrader for full tilgang" : "Inkludert i ditt abonnement"}
        </h2>

        {(status === "freemium" || isBlockedStatus) && (
          <>
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 12, color: MUTED, fontWeight: 600, textTransform: "uppercase", letterSpacing: 1, marginBottom: 8 }}>
                Gratis
              </div>
              {FREEMIUM_FEATURES.map((f) => (
                <div key={f} style={{ fontSize: 14, display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}>
                  <span style={{ color: ACCENT }}>✓</span> {f}
                </div>
              ))}
            </div>
            <div style={{ borderTop: `1px solid ${BORDER}`, paddingTop: 12 }}>
              <div style={{ fontSize: 12, color: ACCENT, fontWeight: 600, textTransform: "uppercase", letterSpacing: 1, marginBottom: 8 }}>
                Betalt
              </div>
              {PAID_FEATURES.map((f) => (
                <div key={f} style={{ fontSize: 14, display: "flex", alignItems: "center", gap: 8, padding: "4px 0", opacity: isBlockedStatus ? 1 : 0.5 }}>
                  <span style={{ color: isBlockedStatus ? ACCENT : MUTED }}>{isBlockedStatus ? "✓" : "✗"}</span> {f}
                </div>
              ))}
            </div>
          </>
        )}

        {!isBlockedStatus && status !== "freemium" && (
          PAID_FEATURES.map((f) => (
            <div key={f} style={{ fontSize: 14, display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}>
              <span style={{ color: ACCENT }}>✓</span> {f}
            </div>
          ))
        )}
      </div>

      {/* Plan selection + subscribe CTA — admin only, freemium or blocked */}
      {isAdmin && canSubscribe && (
        <div style={{ marginBottom: 24 }}>
          <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>Velg abonnement</h2>

          <div style={{ display: "grid", gap: 8, marginBottom: 16 }}>
            {ACTIVE_PLANS.map((p) => {
              const key = p.id as Plan;
              const checked = selectedPlan === key;
              return (
                <label key={key} style={{
                  display: "flex", alignItems: "center", gap: 12,
                  background: checked ? `${ACCENT}14` : BG3,
                  border: `1px solid ${checked ? ACCENT : BORDER}`,
                  borderRadius: 10, padding: "12px 14px",
                  cursor: "pointer", transition: "border-color .15s",
                }}>
                  <input
                    type="radio"
                    name="plan"
                    value={key}
                    checked={checked}
                    onChange={() => setSelectedPlan(key)}
                    style={{ accentColor: ACCENT }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{p.label}</div>
                    <div style={{ fontSize: 13, color: MUTED }}>{p.period}</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontWeight: 700, fontSize: 18, color: checked ? ACCENT : TEXT }}>{p.price},-</div>
                    {p.savings && (
                      <div style={{ fontSize: 11, color: ACCENT, fontWeight: 600 }}>{p.savings}</div>
                    )}
                    {p.isEarlybird && (
                      <div style={{ fontSize: 10, color: "#fbbf24", fontWeight: 600 }}>Earlybird</div>
                    )}
                  </div>
                </label>
              );
            })}
          </div>

          {actionMsg && (
            <div style={{ fontSize: 13, color: DANGER, marginBottom: 12, padding: "8px 12px", background: `${DANGER}14`, borderRadius: 8 }}>
              {actionMsg}
            </div>
          )}

          <button
            onClick={startSubscription}
            disabled={subscribing}
            style={{
              width: "100%", padding: "13px 20px",
              background: subscribing ? `${ACCENT}88` : ACCENT,
              color: "#fff", fontWeight: 700, borderRadius: 999,
              border: "none", fontSize: 15, cursor: subscribing ? "not-allowed" : "pointer",
              display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            }}
          >
            {subscribing && (
              <div style={{ width: 16, height: 16, borderRadius: 999, border: "2px solid #fff8", borderTopColor: "#fff", animation: "spin 0.8s linear infinite" }} />
            )}
            {subscribing ? "Venter på Vipps…" : "Start med 14 dagers gratis prøveperiode"}
          </button>
          <div style={{ fontSize: 12, color: MUTED, textAlign: "center", marginTop: 8 }}>
            Ingen binding. Betal via Vipps. Avslutt når som helst.
          </div>
        </div>
      )}

      {/* Plan change — admin only, active/trialing/past_due */}
      {isAdmin && canCancel && !cancelConfirm && !showChangePlan && (
        <div style={{ marginBottom: 12 }}>
          {actionMsg && (
            <div style={{ fontSize: 13, color: ACCENT, marginBottom: 10, padding: "8px 12px", background: `${ACCENT}14`, borderRadius: 8 }}>
              {actionMsg}
            </div>
          )}
          <div style={{ fontSize: 13, color: MUTED, textAlign: "center", marginBottom: 12 }}>
            Administrer abonnementet ditt i Vipps-appen.
          </div>
          <button
            onClick={() => { setShowChangePlan(true); setActionMsg(null); }}
            style={{
              width: "100%", padding: "11px 20px", marginBottom: 8,
              background: BG3, color: TEXT,
              border: `1px solid ${BORDER}`, borderRadius: 999,
              fontWeight: 600, fontSize: 14, cursor: "pointer",
            }}
          >
            Bytt plan
          </button>
          <button
            onClick={() => setCancelConfirm(true)}
            style={{
              width: "100%", padding: "11px 20px",
              background: "transparent", color: DANGER,
              border: `1px solid ${DANGER}44`, borderRadius: 999,
              fontWeight: 600, fontSize: 14, cursor: "pointer",
            }}
          >
            Avslutt abonnement
          </button>
        </div>
      )}

      {/* Plan change picker */}
      {isAdmin && canCancel && showChangePlan && !cancelConfirm && (
        <div style={{ background: BG3, border: `1px solid ${BORDER}`, borderRadius: 12, padding: 16, marginBottom: 20 }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Bytt plan</div>
          <div style={{ fontSize: 13, color: MUTED, marginBottom: 14 }}>
            Den nåværende Vipps-avtalen avsluttes og du sendes til Vipps for å godkjenne ny avtale.
            {info?.current_period_end && ` Du beholder tilgang ut ${formatDate(info.current_period_end)}.`}
          </div>
          <div style={{ display: "grid", gap: 8, marginBottom: 14 }}>
            {ACTIVE_PLANS.map((p) => {
              const key = p.id as Plan;
              const isCurrent = info?.plan === key;
              const checked = selectedPlan === key;
              return (
                <label key={key} style={{
                  display: "flex", alignItems: "center", gap: 12,
                  background: checked ? `${ACCENT}14` : BG2,
                  border: `1px solid ${checked ? ACCENT : BORDER}`,
                  borderRadius: 10, padding: "10px 12px",
                  cursor: isCurrent ? "default" : "pointer", opacity: isCurrent ? 0.5 : 1,
                }}>
                  <input type="radio" name="changePlan" value={key} checked={checked}
                    disabled={isCurrent} onChange={() => setSelectedPlan(key)}
                    style={{ accentColor: ACCENT }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{p.label}{isCurrent ? " (nåværende)" : ""}</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontWeight: 700, fontSize: 16, color: checked ? ACCENT : TEXT }}>{p.price},-</div>
                    {p.isEarlybird && (
                      <div style={{ fontSize: 10, color: "#fbbf24", fontWeight: 600 }}>Earlybird</div>
                    )}
                  </div>
                </label>
              );
            })}
          </div>
          {actionMsg && (
            <div style={{ fontSize: 13, color: DANGER, marginBottom: 10, padding: "8px 12px", background: `${DANGER}14`, borderRadius: 8 }}>
              {actionMsg}
            </div>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={changePlan}
              disabled={changingPlan || selectedPlan === info?.plan}
              style={{
                flex: 1, padding: "10px 0",
                background: changingPlan ? `${ACCENT}88` : ACCENT,
                color: "#fff", border: "none", borderRadius: 8,
                fontWeight: 700, fontSize: 14,
                cursor: changingPlan || selectedPlan === info?.plan ? "not-allowed" : "pointer",
              }}
            >
              {changingPlan ? "Venter på Vipps…" : "Bytt til denne planen"}
            </button>
            <button
              onClick={() => { setShowChangePlan(false); setActionMsg(null); }}
              style={{
                flex: 1, padding: "10px 0",
                background: BG2, color: TEXT,
                border: `1px solid ${BORDER}`, borderRadius: 8,
                fontWeight: 600, fontSize: 14, cursor: "pointer",
              }}
            >
              Avbryt
            </button>
          </div>
        </div>
      )}

      {/* Cancel confirm dialog */}
      {isAdmin && canCancel && cancelConfirm && (
        <div style={{ background: BG3, border: `1px solid ${DANGER}40`, borderRadius: 12, padding: 16, marginBottom: 20 }}>
          <div style={{ fontWeight: 700, color: DANGER, marginBottom: 8 }}>Er du sikker?</div>
          <div style={{ fontSize: 14, color: MUTED, marginBottom: 14 }}>
            Abonnementet avsluttes. Du beholder tilgang ut den betalte perioden.
          </div>
          {actionMsg && (
            <div style={{ fontSize: 13, color: DANGER, marginBottom: 10 }}>{actionMsg}</div>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={cancelSubscription}
              disabled={cancelling}
              style={{
                flex: 1, padding: "10px 0",
                background: DANGER, color: "#fff",
                border: "none", borderRadius: 8, fontWeight: 700, fontSize: 14,
                cursor: cancelling ? "not-allowed" : "pointer", opacity: cancelling ? 0.7 : 1,
              }}
            >
              {cancelling ? "Avslutter…" : "Ja, avslutt"}
            </button>
            <button
              onClick={() => { setCancelConfirm(false); setActionMsg(null); }}
              disabled={cancelling}
              style={{
                flex: 1, padding: "10px 0",
                background: BG2, color: TEXT,
                border: `1px solid ${BORDER}`, borderRadius: 8, fontWeight: 600, fontSize: 14,
                cursor: "pointer",
              }}
            >
              Avbryt
            </button>
          </div>
        </div>
      )}

      {/* GDPR notice for cancelled/expired */}
      {(status === "cancelled" || status === "expired") && info?.cancelled_at && (
        <div style={{ marginTop: 24, padding: "12px 14px", background: BG3, borderRadius: 8, border: `1px solid ${BORDER}` }}>
          <div style={{ fontSize: 12, color: MUTED }}>
            ℹ️ Familiedata beholdes i 90 dager etter utløp, deretter slettes all data automatisk.
            Du kan eksportere data fra admin-panelet i mellomtiden.
          </div>
        </div>
      )}
    </div>
  );
}
