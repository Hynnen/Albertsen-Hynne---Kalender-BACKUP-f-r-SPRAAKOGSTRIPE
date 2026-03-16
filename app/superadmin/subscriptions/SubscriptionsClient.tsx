"use client";
// app/superadmin/subscriptions/SubscriptionsClient.tsx

import React, { useEffect, useState, useCallback } from "react";

// ── Types ────────────────────────────────────────────────────────────────────

type SubStatus = "freemium" | "trialing" | "active" | "past_due" | "paused" | "cancelled" | "expired" | "gifted";

type FamilyRow = {
  familyId: string;
  familyName: string;
  status: SubStatus;
  plan: string | null;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  gracePeriodEnd: string | null;
  cancelledAt: string | null;
  dataDeleteAt: string | null;
  adminUserId: string | null;
  adminEmail: string | null;
  vippsAgreementId: string | null;
};

type Stats = {
  active: number; trialing: number; past_due: number;
  freemium: number; cancelled: number; expired: number; gifted: number;
  mrrOere: number; churn30d: number;
};

type SubEvent = { id: string; event_type: string; payload: Record<string, unknown> | null; created_at: string };
type VippsCharge = { id: string; status: string; amount: number; description: string; due: string };
type FamilyMember = { userId: string; displayName: string; role: string; roleLabel: string; email: string | null; lastSeen: string | null; joinedAt: string };

// ── Colours ──────────────────────────────────────────────────────────────────

const BG = "#010409"; const BG2 = "#0d1117"; const BG3 = "#161b22";
const BORDER = "#30363d"; const TEXT = "#e6edf3"; const MUTED = "#8b949e";
const ACCENT = "#52b375"; const WARN = "#d97706"; const DANGER = "#b91c1c";

const STATUS_COLOR: Record<string, string> = {
  active: ACCENT, trialing: ACCENT, gifted: ACCENT,
  past_due: WARN, freemium: MUTED,
  cancelled: DANGER, expired: DANGER, paused: WARN,
};
const STATUS_LABEL: Record<string, string> = {
  active: "Aktiv", trialing: "Prøveperiode", gifted: "Gifted",
  past_due: "Forsinket", freemium: "Freemium",
  cancelled: "Kansellert", expired: "Utløpt", paused: "Pauset",
};
const PLAN_LABEL: Record<string, string> = {
  monthly: "Månedlig", biannual: "Halvårlig", annual: "Årlig", gifted: "Gifted",
};

function fmt(iso: string | null | undefined) {
  if (!iso) return "–";
  return new Date(iso).toLocaleDateString("nb-NO", { day: "numeric", month: "short", year: "numeric" });
}
function fmtOere(oere: number) {
  return `${(oere / 100).toFixed(0)} kr`;
}

type FilterTab = "all" | SubStatus;
const FILTER_TABS: { key: FilterTab; label: string }[] = [
  { key: "all",       label: "Alle"         },
  { key: "active",    label: "Aktive"       },
  { key: "trialing",  label: "Prøveperiode" },
  { key: "past_due",  label: "Forsinket"    },
  { key: "freemium",  label: "Freemium"     },
  { key: "cancelled", label: "Kansellert"   },
  { key: "gifted",    label: "Gifted"       },
];

// ── Modal helpers ─────────────────────────────────────────────────────────────

function Modal({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <div onClick={(e) => e.target === e.currentTarget && onClose()}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 16 }}>
      <div style={{ background: BG3, border: `1px solid ${BORDER}`, borderRadius: 14, padding: "24px", width: "100%", maxWidth: 500, boxSizing: "border-box", maxHeight: "85vh", overflowY: "auto" }}>
        {children}
      </div>
    </div>
  );
}

function Btn({ onClick, disabled, variant = "default", children, style }: {
  onClick?: () => void; disabled?: boolean;
  variant?: "default" | "accent" | "danger" | "ghost";
  children: React.ReactNode; style?: React.CSSProperties;
}) {
  const bg = variant === "accent" ? ACCENT : variant === "danger" ? DANGER : variant === "ghost" ? "transparent" : BG2;
  return (
    <button onClick={onClick} disabled={disabled} style={{
      background: bg, color: TEXT, border: `1px solid ${variant === "ghost" ? BORDER : bg}`,
      borderRadius: 7, padding: "6px 12px", fontSize: 13, fontWeight: 600,
      cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.6 : 1,
      ...style,
    }}>{children}</button>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function SubscriptionsClient() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [families, setFamilies] = useState<FamilyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");

  // Modals
  const [giftedModal, setGiftedModal] = useState<FamilyRow | null>(null);
  const [giftedExpiry, setGiftedExpiry] = useState("");
  const [giftedBusy, setGiftedBusy] = useState(false);
  const [giftedMsg, setGiftedMsg] = useState<string | null>(null);

  const [eventsModal, setEventsModal] = useState<FamilyRow | null>(null);
  const [events, setEvents] = useState<SubEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);

  const [membersModal, setMembersModal] = useState<FamilyRow | null>(null);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);

  const [refundModal, setRefundModal] = useState<FamilyRow | null>(null);
  const [charges, setCharges] = useState<VippsCharge[]>([]);
  const [chargesLoading, setChargesLoading] = useState(false);
  const [selectedCharge, setSelectedCharge] = useState<string>("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundDesc, setRefundDesc] = useState("Refusjon fra Familio");
  const [refundBusy, setRefundBusy] = useState(false);
  const [refundMsg, setRefundMsg] = useState<string | null>(null);

  const [actionBusy, setActionBusy] = useState<string | null>(null); // familyId being actioned
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/superadmin/subscriptions", { cache: "no-store" });
    const j = await res.json().catch(() => ({}));
    setStats(j.stats ?? null);
    setFamilies(j.families ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function doAction(familyId: string, action: string, extra?: object) {
    setActionBusy(familyId);
    setActionMsg(null);
    const res = await fetch(`/api/superadmin/subscriptions/${familyId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) setActionMsg(j.error ?? "Noe gikk galt");
    else await load();
    setActionBusy(null);
  }

  async function openEvents(row: FamilyRow) {
    setEventsModal(row);
    setEventsLoading(true);
    const res = await fetch(`/api/superadmin/subscriptions/${row.familyId}/events`);
    const j = await res.json().catch(() => ({}));
    setEvents(j.events ?? []);
    setEventsLoading(false);
  }

  async function openMembers(row: FamilyRow) {
    setMembersModal(row);
    setMembers([]);
    setMembersLoading(true);
    const res = await fetch(`/api/superadmin/subscriptions/${row.familyId}/members`);
    const j = await res.json().catch(() => ({}));
    setMembers(j.members ?? []);
    setMembersLoading(false);
  }

  async function openRefund(row: FamilyRow) {
    setRefundModal(row);
    setCharges([]);
    setSelectedCharge("");
    setRefundAmount("");
    setRefundMsg(null);
    setChargesLoading(true);
    const res = await fetch(`/api/superadmin/subscriptions/${row.familyId}/refund`);
    const j = await res.json().catch(() => ({}));
    setCharges(j.charges ?? []);
    setChargesLoading(false);
  }

  async function submitRefund(manual = false) {
    if (!refundModal) return;
    setRefundBusy(true);
    setRefundMsg(null);
    const amountOere = manual ? 0 : Math.round(parseFloat(refundAmount) * 100);
    const res = await fetch(`/api/superadmin/subscriptions/${refundModal.familyId}/refund`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chargeId: selectedCharge, amountOere, description: refundDesc, manual }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) setRefundMsg(j.error ?? "Noe gikk galt");
    else { setRefundMsg("✓ Refusjon registrert"); setTimeout(() => setRefundModal(null), 1500); }
    setRefundBusy(false);
  }

  const filtered = families.filter((r) => {
    if (filter !== "all" && r.status !== filter) return false;
    if (search) {
      const q = search.toLowerCase();
      return r.familyName.toLowerCase().includes(q) || (r.adminEmail ?? "").toLowerCase().includes(q);
    }
    return true;
  });

  if (loading) return (
    <div style={{ background: BG, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", color: TEXT, fontFamily: "system-ui" }}>
      Laster…
    </div>
  );

  return (
    <div style={{ background: BG, minHeight: "100vh", color: TEXT, fontFamily: "system-ui", padding: "24px 16px" }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } } * { box-sizing: border-box; }`}</style>

      {/* Header */}
      <div style={{ maxWidth: 1100, margin: "0 auto 24px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 4 }}>
          <a href="/" style={{ color: MUTED, textDecoration: "none", fontSize: 13 }}>← Tilbake</a>
        </div>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Superadmin · Abonnementer</h1>
      </div>

      {/* Stats */}
      {stats && (
        <div style={{ maxWidth: 1100, margin: "0 auto 24px", display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(140px,1fr))", gap: 10 }}>
          {[
            { label: "Aktive",       value: stats.active,                color: ACCENT  },
            { label: "Prøveperiode", value: stats.trialing,              color: ACCENT  },
            { label: "Forsinket",    value: stats.past_due,              color: WARN    },
            { label: "Freemium",     value: stats.freemium,              color: MUTED   },
            { label: "Gifted",       value: stats.gifted,                color: ACCENT  },
            { label: "Kansellert",   value: stats.cancelled,             color: DANGER  },
            { label: "MRR",          value: fmtOere(stats.mrrOere),      color: ACCENT  },
            { label: "Churn 30d",    value: stats.churn30d,              color: WARN    },
          ].map((s) => (
            <div key={s.label} style={{ background: BG3, border: `1px solid ${BORDER}`, borderRadius: 10, padding: "12px 14px" }}>
              <div style={{ fontSize: 11, color: MUTED, textTransform: "uppercase", letterSpacing: 1, marginBottom: 4 }}>{s.label}</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: s.color }}>{s.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Filters + search */}
      <div style={{ maxWidth: 1100, margin: "0 auto 16px", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          {FILTER_TABS.map((t) => (
            <button key={t.key} onClick={() => setFilter(t.key)} style={{
              padding: "5px 12px", borderRadius: 999, fontSize: 13, fontWeight: 600,
              border: `1px solid ${filter === t.key ? ACCENT : BORDER}`,
              background: filter === t.key ? `${ACCENT}22` : "transparent",
              color: filter === t.key ? ACCENT : MUTED, cursor: "pointer",
            }}>{t.label}</button>
          ))}
        </div>
        <input value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Søk på navn eller e-post…"
          style={{ marginLeft: "auto", padding: "6px 12px", borderRadius: 8, border: `1px solid ${BORDER}`, background: BG2, color: TEXT, fontSize: 13, minWidth: 220 }}
        />
      </div>

      {/* Action error */}
      {actionMsg && (
        <div style={{ maxWidth: 1100, margin: "0 auto 12px", padding: "8px 14px", background: `${DANGER}14`, border: `1px solid ${DANGER}44`, borderRadius: 8, color: DANGER, fontSize: 13 }}>
          {actionMsg}
        </div>
      )}

      {/* Table */}
      <div style={{ maxWidth: 1100, margin: "0 auto", overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: `1px solid ${BORDER}`, color: MUTED, textAlign: "left" }}>
              {["Familie", "Status", "Plan", "Neste forfall", "Admin e-post", "Handlinger"].map((h) => (
                <th key={h} style={{ padding: "8px 12px", fontWeight: 600, whiteSpace: "nowrap" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={6} style={{ padding: "24px 12px", color: MUTED, textAlign: "center" }}>Ingen familier funnet</td></tr>
            )}
            {filtered.map((row) => {
              const busy = actionBusy === row.familyId;
              const col = STATUS_COLOR[row.status] ?? MUTED;
              return (
                <tr key={row.familyId} style={{ borderBottom: `1px solid ${BORDER}22` }}>
                  <td style={{ padding: "10px 12px" }}>
                    <button onClick={() => openMembers(row)} style={{
                      background: "none", border: "none", padding: 0,
                      color: TEXT, fontWeight: 600, fontSize: 13,
                      cursor: "pointer", textDecoration: "underline",
                      textDecorationColor: `${MUTED}66`, textUnderlineOffset: 3,
                    }}>
                      {row.familyName}
                    </button>
                  </td>
                  <td style={{ padding: "10px 12px" }}>
                    <span style={{ padding: "2px 9px", borderRadius: 999, fontSize: 12, fontWeight: 700, background: `${col}22`, color: col, border: `1px solid ${col}44` }}>
                      {STATUS_LABEL[row.status] ?? row.status}
                    </span>
                  </td>
                  <td style={{ padding: "10px 12px", color: MUTED }}>{PLAN_LABEL[row.plan ?? ""] ?? row.plan ?? "–"}</td>
                  <td style={{ padding: "10px 12px", color: MUTED, whiteSpace: "nowrap" }}>{fmt(row.currentPeriodEnd)}</td>
                  <td style={{ padding: "10px 12px", color: MUTED }}>{row.adminEmail ?? "–"}</td>
                  <td style={{ padding: "10px 12px" }}>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <Btn variant="accent" disabled={busy} onClick={() => { setGiftedModal(row); setGiftedExpiry(""); setGiftedMsg(null); }}>
                        Gifted
                      </Btn>
                      {row.status === "gifted" && (
                        <Btn variant="ghost" disabled={busy} onClick={() => doAction(row.familyId, "revoke-gifted")}>
                          Tilbakekall
                        </Btn>
                      )}
                      {row.status !== "freemium" && (
                        <Btn variant="ghost" disabled={busy} onClick={() => doAction(row.familyId, "freemium")}>
                          Freemium
                        </Btn>
                      )}
                      <Btn variant="ghost" disabled={busy} onClick={() => openEvents(row)}>Logg</Btn>
                      {row.vippsAgreementId && (
                        <Btn variant="ghost" disabled={busy} onClick={() => openRefund(row)}>Refusjon</Btn>
                      )}
                      {busy && <span style={{ fontSize: 12, color: MUTED, alignSelf: "center" }}>…</span>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ── Members modal ────────────────────────────────────────────────────── */}
      {membersModal && (
        <Modal onClose={() => setMembersModal(null)}>
          <h2 style={{ margin: "0 0 4px", fontSize: 18, fontWeight: 700 }}>Familiemedlemmer</h2>
          <p style={{ margin: "0 0 16px", fontSize: 13, color: MUTED }}>{membersModal.familyName}</p>
          {membersLoading ? (
            <div style={{ color: MUTED, fontSize: 13 }}>Laster…</div>
          ) : members.length === 0 ? (
            <div style={{ color: MUTED, fontSize: 13 }}>Ingen medlemmer funnet.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {members.map((m) => {
                const roleColor = m.role === "admin" ? ACCENT : m.roleLabel === "Barn" ? "#a78bfa" : MUTED;
                return (
                  <div key={m.userId} style={{ background: BG2, border: `1px solid ${BORDER}`, borderRadius: 10, padding: "12px 14px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                      <span style={{ fontWeight: 700, fontSize: 14, flex: 1 }}>{m.displayName}</span>
                      <span style={{
                        fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 999,
                        background: `${roleColor}22`, color: roleColor, border: `1px solid ${roleColor}44`,
                      }}>{m.roleLabel}</span>
                    </div>
                    <div style={{ fontSize: 12, color: MUTED, display: "flex", flexDirection: "column", gap: 2 }}>
                      {m.email && <span>✉ {m.email}</span>}
                      {!m.email && <span style={{ fontStyle: "italic" }}>Barnkonto (ingen e-post)</span>}
                      <span>Sist sett: {m.lastSeen ? fmt(m.lastSeen) : "Aldri"}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <Btn variant="ghost" style={{ marginTop: 16, width: "100%" }} onClick={() => setMembersModal(null)}>Lukk</Btn>
        </Modal>
      )}

      {/* ── Gifted modal ─────────────────────────────────────────────────────── */}
      {giftedModal && (
        <Modal onClose={() => setGiftedModal(null)}>
          <h2 style={{ margin: "0 0 6px", fontSize: 18, fontWeight: 700 }}>Gi gifted-tilgang</h2>
          <p style={{ margin: "0 0 16px", fontSize: 14, color: MUTED }}>{giftedModal.familyName}</p>
          <label style={{ display: "block", fontSize: 13, color: MUTED, marginBottom: 6 }}>
            Utløpsdato (valgfri — blank = ingen utløp)
          </label>
          <input type="date" value={giftedExpiry} onChange={(e) => setGiftedExpiry(e.target.value)}
            style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: `1px solid ${BORDER}`, background: BG2, color: TEXT, fontSize: 14, marginBottom: 14 }}
          />
          {giftedMsg && <div style={{ marginBottom: 10, fontSize: 13, color: giftedMsg.startsWith("✓") ? ACCENT : DANGER }}>{giftedMsg}</div>}
          <div style={{ display: "flex", gap: 8 }}>
            <Btn variant="accent" disabled={giftedBusy} style={{ flex: 1 }} onClick={async () => {
              setGiftedBusy(true); setGiftedMsg(null);
              const res = await fetch(`/api/superadmin/subscriptions/${giftedModal.familyId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "gifted", expiryDate: giftedExpiry || null }),
              });
              const j = await res.json().catch(() => ({}));
              if (!res.ok) { setGiftedMsg(j.error ?? "Feil"); }
              else { setGiftedMsg("✓ Gifted-tilgang gitt"); await load(); setTimeout(() => setGiftedModal(null), 1200); }
              setGiftedBusy(false);
            }}>
              {giftedBusy ? "…" : "Gi tilgang"}
            </Btn>
            <Btn variant="ghost" onClick={() => setGiftedModal(null)}>Avbryt</Btn>
          </div>
        </Modal>
      )}

      {/* ── Events modal ─────────────────────────────────────────────────────── */}
      {eventsModal && (
        <Modal onClose={() => setEventsModal(null)}>
          <h2 style={{ margin: "0 0 4px", fontSize: 18, fontWeight: 700 }}>Hendelseslogg</h2>
          <p style={{ margin: "0 0 16px", fontSize: 13, color: MUTED }}>{eventsModal.familyName}</p>
          {eventsLoading ? (
            <div style={{ color: MUTED, fontSize: 13 }}>Laster…</div>
          ) : events.length === 0 ? (
            <div style={{ color: MUTED, fontSize: 13 }}>Ingen hendelser registrert ennå.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {events.map((e) => (
                <div key={e.id} style={{ background: BG2, border: `1px solid ${BORDER}`, borderRadius: 8, padding: "10px 12px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>{e.event_type}</span>
                    <span style={{ fontSize: 12, color: MUTED }}>{fmt(e.created_at)}</span>
                  </div>
                  {e.payload && (
                    <pre style={{ margin: 0, fontSize: 11, color: MUTED, overflowX: "auto", whiteSpace: "pre-wrap" }}>
                      {JSON.stringify(e.payload, null, 2)}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )}
          <Btn variant="ghost" style={{ marginTop: 16, width: "100%" }} onClick={() => setEventsModal(null)}>Lukk</Btn>
        </Modal>
      )}

      {/* ── Refund modal ─────────────────────────────────────────────────────── */}
      {refundModal && (
        <Modal onClose={() => setRefundModal(null)}>
          <h2 style={{ margin: "0 0 4px", fontSize: 18, fontWeight: 700 }}>Refusjon</h2>
          <p style={{ margin: "0 0 16px", fontSize: 13, color: MUTED }}>{refundModal.familyName}</p>

          {chargesLoading ? (
            <div style={{ color: MUTED, fontSize: 13 }}>Henter Vipps-trekk…</div>
          ) : charges.length === 0 ? (
            <div style={{ color: MUTED, fontSize: 13, marginBottom: 12 }}>Ingen trekk funnet for denne avtalen.</div>
          ) : (
            <>
              <label style={{ fontSize: 13, color: MUTED, marginBottom: 6, display: "block" }}>Velg trekk</label>
              <select value={selectedCharge} onChange={(e) => {
                setSelectedCharge(e.target.value);
                const c = charges.find((x) => x.id === e.target.value);
                if (c) setRefundAmount((c.amount / 100).toFixed(0));
              }} style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: `1px solid ${BORDER}`, background: BG2, color: TEXT, fontSize: 13, marginBottom: 12 }}>
                <option value="">– Velg –</option>
                {charges.filter((c) => c.status === "CAPTURED" || c.status === "RESERVED").map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.due} · {fmtOere(c.amount)} · {c.status}
                  </option>
                ))}
              </select>

              <label style={{ fontSize: 13, color: MUTED, marginBottom: 6, display: "block" }}>Beløp (kr)</label>
              <input type="number" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)}
                style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: `1px solid ${BORDER}`, background: BG2, color: TEXT, fontSize: 14, marginBottom: 12 }}
              />

              <label style={{ fontSize: 13, color: MUTED, marginBottom: 6, display: "block" }}>Beskrivelse</label>
              <input value={refundDesc} onChange={(e) => setRefundDesc(e.target.value)}
                style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: `1px solid ${BORDER}`, background: BG2, color: TEXT, fontSize: 14, marginBottom: 14 }}
              />
            </>
          )}

          {refundMsg && <div style={{ marginBottom: 10, fontSize: 13, color: refundMsg.startsWith("✓") ? ACCENT : DANGER }}>{refundMsg}</div>}

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {selectedCharge && (
              <Btn variant="accent" disabled={refundBusy || !refundAmount} style={{ flex: 1 }} onClick={() => submitRefund(false)}>
                {refundBusy ? "…" : "Refunder via Vipps"}
              </Btn>
            )}
            <Btn variant="ghost" disabled={refundBusy || !selectedCharge} onClick={() => submitRefund(true)}>
              Marker manuelt håndtert
            </Btn>
            <Btn variant="ghost" onClick={() => setRefundModal(null)}>Avbryt</Btn>
          </div>
        </Modal>
      )}
    </div>
  );
}
