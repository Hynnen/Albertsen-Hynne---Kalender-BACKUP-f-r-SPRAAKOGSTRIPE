"use client";
// app/ukepenger/UkepengerClient.tsx

import React, { CSSProperties, useEffect, useState } from "react";

// -------- TYPER --------
type FamilyRole = "admin" | "parent" | "child" | "member";

type ChoreTemplate = {
  id: string;
  title: string;
  default_value: number;
  created_at: string;
};

type ChoreAssignment = {
  id: string;
  title: string;
  value: number;
  assigned_to: string;
  assigned_by: string;
  week_start: string;
  done_at: string | null;
  verified_at: string | null;
  verified_by: string | null;
  template_id: string | null;
  created_at: string;
};

type Child = {
  user_id: string;
  display_name: string;
  vipps_number?: string | null;
};

type Payment = {
  id: string;
  child_id: string;
  paid_by: string;
  amount: number;
  method: "vipps" | "cash" | "other";
  note: string | null;
  paid_at: string;
};

type Tab = "tasks" | "templates";

// -------- UKE-HJELPER --------
function startOfWeek(d: Date): Date {
  const n = new Date(d);
  const dow = (n.getDay() + 6) % 7;
  n.setHours(0, 0, 0, 0);
  n.setDate(n.getDate() - dow);
  return n;
}

function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d as unknown as number) - (yearStart as unknown as number)) / 86400000 + 1) / 7);
}

function addDays(d: Date, days: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}

// -------- STYLING --------
const BG = "#010409";
const BG2 = "#0d1117";
const BG3 = "#161b22";
const BORDER = "#30363d";
const TEXT = "#e6edf3";
const ACCENT = "#52b375";
const WARN = "#d97706";
const DANGER = "#b91c1c";

const btn: CSSProperties = {
  padding: "7px 14px",
  borderRadius: 999,
  border: `1px solid #4b5563`,
  background: "#1a1f2b",
  color: TEXT,
  cursor: "pointer",
  fontSize: 14,
};

const btnAccent: CSSProperties = {
  ...btn,
  background: ACCENT,
  border: `1px solid ${ACCENT}`,
  color: "#fff",
  fontWeight: 600,
};

const btnDanger: CSSProperties = {
  ...btn,
  border: `1px solid ${DANGER}`,
  color: "#fee2e2",
};

const inputStyle: CSSProperties = {
  width: "100%",
  background: BG2,
  color: TEXT,
  border: `1px solid ${BORDER}`,
  padding: "8px 10px",
  borderRadius: 8,
  fontSize: 15,
  boxSizing: "border-box",
};

const card: CSSProperties = {
  background: BG2,
  border: `1px solid ${BORDER}`,
  borderRadius: 12,
  padding: 14,
};

const spinner: CSSProperties = {
  width: 20,
  height: 20,
  borderRadius: 999,
  border: "3px solid #30363d",
  borderTopColor: TEXT,
  animation: "spin 0.8s linear infinite",
  display: "inline-block",
};

if (typeof document !== "undefined") {
  const s = document.createElement("style");
  s.innerHTML = `@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`;
  document.head.appendChild(s);
}

// -------- HOVED-KOMPONENT --------
export default function UkepengerClient() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [role, setRole] = useState<FamilyRole | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  const [weekStart, setWeekStart] = useState<Date>(() => startOfWeek(new Date()));
  const [children, setChildren] = useState<Child[]>([]);
  const [templates, setTemplates] = useState<ChoreTemplate[]>([]);
  const [assignments, setAssignments] = useState<ChoreAssignment[]>([]);
  const [allAssignments, setAllAssignments] = useState<ChoreAssignment[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [tab, setTab] = useState<Tab>("tasks");

  // --- Ny mal ---
  const [showTemplateForm, setShowTemplateForm] = useState(false);
  const [newTemplateTitle, setNewTemplateTitle] = useState("");
  const [newTemplateValue, setNewTemplateValue] = useState("");

  // --- Ny oppgave modal ---
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignTitle, setAssignTitle] = useState("");
  const [assignValue, setAssignValue] = useState("");
  const [assignTo, setAssignTo] = useState("");
  const [assignFromTemplate, setAssignFromTemplate] = useState<string>("");

  const [busyId, setBusyId] = useState<string | null>(null);
  const [requireVerification, setRequireVerification] = useState(true);
  const [settingsBusy, setSettingsBusy] = useState(false);

  // --- Utbetaling ---
  const [payments, setPayments] = useState<Payment[]>([]);
  const [payoutChild, setPayoutChild] = useState<Child | null>(null);
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutMethod, setPayoutMethod] = useState<"vipps" | "cash" | "other">("cash");
  const [payoutNote, setPayoutNote] = useState("");
  const [payoutBusy, setPayoutBusy] = useState(false);
  // Vipps-hint overlay — foreldre bekrefter betalingen her
  const [vippsHint, setVippsHint] = useState<{ childId: string; name: string; number: string; amount: number } | null>(null);
  const [vippsConfirmBusy, setVippsConfirmBusy] = useState(false);

  const weekStartStr = toDateStr(weekStart);
  const weekNum = getWeekNumber(weekStart);

  const isParentOrAdmin = role === "admin" || role === "parent";
  const isChild = role === "child";

  // --- Auth-sjekk og rolle ---
  useEffect(() => {
    async function init() {
      const [familyRes, memberRes] = await Promise.all([
        fetch("/api/family"),
        fetch("/api/me/role"),
      ]);
      if (!familyRes.ok) { setAuthed(false); return; }
      setAuthed(true);
      if (memberRes.ok) {
        const j = await memberRes.json();
        setRole(j.role as FamilyRole);
        setUserId(j.user_id);
      }
    }
    init().catch(() => setAuthed(false));
  }, []);

  // --- Last innstillinger ---
  useEffect(() => {
    if (!authed) return;
    fetch("/api/chores/settings")
      .then((r) => r.ok ? r.json() : null)
      .then((j) => { if (j) setRequireVerification(j.require_verification ?? true); })
      .catch(() => {});
  }, [authed]);

  // --- Last barn (for foreldre/admin) ---
  useEffect(() => {
    if (!authed || !isParentOrAdmin) return;
    fetch("/api/chores/children")
      .then((r) => r.ok ? r.json() : [])
      .then(setChildren)
      .catch(() => {});
  }, [authed, isParentOrAdmin]);

  // --- Last maler ---
  useEffect(() => {
    if (!authed) return;
    fetch("/api/chores/templates")
      .then((r) => r.ok ? r.json() : [])
      .then(setTemplates)
      .catch(() => {});
  }, [authed]);

  // --- Last assignments for uken ---
  useEffect(() => {
    if (!authed) return;
    loadAssignments(weekStartStr);
  }, [authed, weekStartStr]);

  // --- Last alle assignments (for totalsaldo) ---
  useEffect(() => {
    if (!authed) return;
    fetch("/api/chores/assignments")
      .then((r) => r.ok ? r.json() : [])
      .then(setAllAssignments)
      .catch(() => {});
  }, [authed]);

  // --- Last utbetalinger ---
  useEffect(() => {
    if (!authed) return;
    fetch("/api/chores/payments")
      .then((r) => r.ok ? r.json() : [])
      .then(setPayments)
      .catch(() => {});
  }, [authed]);

  async function loadAssignments(ws: string) {
    setLoading(true);
    const res = await fetch(`/api/chores/assignments?week_start=${ws}`);
    if (res.ok) setAssignments(await res.json());
    setLoading(false);
  }

  async function refreshAll() {
    setRefreshing(true);
    await Promise.all([
      fetch("/api/chores/children").then((r) => r.ok ? r.json() : []).then(setChildren).catch(() => {}),
      fetch("/api/chores/templates").then((r) => r.ok ? r.json() : []).then(setTemplates).catch(() => {}),
      fetch("/api/chores/assignments").then((r) => r.ok ? r.json() : []).then(setAllAssignments).catch(() => {}),
      fetch("/api/chores/payments").then((r) => r.ok ? r.json() : []).then(setPayments).catch(() => {}),
      loadAssignments(weekStartStr),
    ]);
    setRefreshing(false);
  }

  // -------- FORELDRE: legg til mal --------
  async function addTemplate(e: React.FormEvent) {
    e.preventDefault();
    const title = newTemplateTitle.trim();
    if (!title) return;
    const res = await fetch("/api/chores/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, default_value: parseFloat(newTemplateValue) || 0 }),
    });
    if (res.ok) {
      const j = await res.json();
      setTemplates((prev) => [...prev, j.template].sort((a, b) => a.title.localeCompare(b.title, "nb")));
      setNewTemplateTitle("");
      setNewTemplateValue("");
      setShowTemplateForm(false);
    }
  }

  async function deleteTemplate(id: string) {
    if (!window.confirm("Slette denne malen?")) return;
    setTemplates((prev) => prev.filter((t) => t.id !== id));
    await fetch("/api/chores/templates/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
  }

  // -------- FORELDRE: tildel oppgave --------
  function openAssignModal(templateId?: string, childId?: string) {
    const tpl = templates.find((t) => t.id === templateId);
    setAssignTitle(tpl?.title ?? "");
    setAssignValue(tpl ? String(tpl.default_value) : "");
    setAssignTo(childId ?? children[0]?.user_id ?? "");
    setAssignFromTemplate(templateId ?? "");
    setShowAssignModal(true);
  }

  async function submitAssignment(e: React.FormEvent) {
    e.preventDefault();
    const title = assignTitle.trim();
    if (!title || !assignTo) return;
    const res = await fetch("/api/chores/assignments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        value: parseFloat(assignValue) || 0,
        assigned_to: assignTo,
        week_start: weekStartStr,
        template_id: assignFromTemplate || null,
      }),
    });
    if (res.ok) {
      const j = await res.json();
      setAssignments((prev) => [...prev, j.assignment]);
      // Oppdater allAssignments også
      setAllAssignments((prev) => [...prev, j.assignment]);
      setShowAssignModal(false);
    }
  }

  // -------- BARN: huk av --------
  async function toggleDone(a: ChoreAssignment) {
    const done = !a.done_at;
    setBusyId(a.id);
    const res = await fetch("/api/chores/assignments/done", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: a.id, done }),
    });
    if (res.ok) {
      const j = await res.json();
      const updated = j.assignment;
      setAssignments((prev) => prev.map((x) => x.id === a.id ? { ...x, ...updated } : x));
      setAllAssignments((prev) => prev.map((x) => x.id === a.id ? { ...x, ...updated } : x));
    }
    setBusyId(null);
  }

  // -------- FORELDRE/ADMIN: toggle innstilling --------
  async function toggleRequireVerification() {
    setSettingsBusy(true);
    const newVal = !requireVerification;
    const res = await fetch("/api/chores/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ require_verification: newVal }),
    });
    if (res.ok) setRequireVerification(newVal);
    setSettingsBusy(false);
  }

  // -------- FORELDRE: avslå / angre ferdigmarkering --------
  async function rejectAssignment(a: ChoreAssignment) {
    setBusyId(a.id);
    const res = await fetch("/api/chores/assignments/done", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: a.id, done: false }),
    });
    if (res.ok) {
      const j = await res.json();
      const updated = j.assignment;
      setAssignments((prev) => prev.map((x) => x.id === a.id ? { ...x, ...updated } : x));
      setAllAssignments((prev) => prev.map((x) => x.id === a.id ? { ...x, ...updated } : x));
    }
    setBusyId(null);
  }

  // -------- FORELDRE: verifiser --------
  async function verifyAssignment(a: ChoreAssignment) {
    setBusyId(a.id);
    const res = await fetch("/api/chores/assignments/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: a.id }),
    });
    if (res.ok) {
      const j = await res.json();
      const updated = j.assignment;
      setAssignments((prev) => prev.map((x) => x.id === a.id ? { ...x, verified_at: updated.verified_at, verified_by: updated.verified_by } : x));
      setAllAssignments((prev) => prev.map((x) => x.id === a.id ? { ...x, verified_at: updated.verified_at } : x));
      // Hent fersk data fra server slik at totalEarned alltid er korrekt
      fetch("/api/chores/assignments")
        .then((r) => r.ok ? r.json() : null)
        .then((data) => { if (data) setAllAssignments(data); })
        .catch(() => {});
    }
    setBusyId(null);
  }

  // -------- FORELDRE: slett assignment --------
  async function deleteAssignment(id: string) {
    if (!window.confirm("Slette denne oppgaven?")) return;
    setAssignments((prev) => prev.filter((a) => a.id !== id));
    setAllAssignments((prev) => prev.filter((a) => a.id !== id));
    await fetch("/api/chores/assignments/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
  }

  // -------- SALDO-HJELPER --------
  function earnedThisWeek(childId: string): number {
    return assignments
      .filter((a) => a.assigned_to === childId && a.verified_at)
      .reduce((s, a) => s + a.value, 0);
  }

  function totalEarned(childId: string): number {
    return allAssignments
      .filter((a) => a.assigned_to === childId && a.verified_at)
      .reduce((s, a) => s + a.value, 0);
  }

  function pendingThisWeek(childId: string): number {
    return assignments
      .filter((a) => a.assigned_to === childId && a.done_at && !a.verified_at)
      .reduce((s, a) => s + a.value, 0);
  }

  function totalPaid(childId: string): number {
    return payments
      .filter((p) => p.child_id === childId)
      .reduce((s, p) => s + p.amount, 0);
  }

  function remainingBalance(childId: string): number {
    return Math.max(0, totalEarned(childId) - totalPaid(childId));
  }

  // --- Betal via Vipps ---
  async function payViaVipps(child: Child) {
    const amount = Math.round(remainingBalance(child.user_id));
    if (amount <= 0) return;
    if (!child.vipps_number) return;
    // Kopier nummeret til utklippstavlen og vis bekreftelsesmodal
    try { await navigator.clipboard.writeText(child.vipps_number); } catch { /* ignorert */ }
    setVippsHint({ childId: child.user_id, name: child.display_name, number: child.vipps_number, amount });
  }

  async function confirmVippsPayment() {
    if (!vippsHint) return;
    setVippsConfirmBusy(true);
    const res = await fetch("/api/chores/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ child_id: vippsHint.childId, amount: vippsHint.amount, method: "vipps", note: null }),
    });
    if (res.ok) {
      const j = await res.json();
      setPayments((prev) => [j.payment, ...prev]);
      // Hent fersk betalingsliste fra server
      fetch("/api/chores/payments").then((r) => r.ok ? r.json() : null).then((data) => { if (data) setPayments(data); }).catch(() => {});
    }
    setVippsConfirmBusy(false);
    setVippsHint(null);
  }

  // --- Registrer utbetaling ---
  function openPayoutModal(child: Child) {
    const balance = remainingBalance(child.user_id);
    setPayoutChild(child);
    setPayoutAmount(balance > 0 ? String(Math.round(balance)) : "");
    setPayoutMethod("cash");
    setPayoutNote("");
  }

  async function submitPayout(e: React.FormEvent) {
    e.preventDefault();
    if (!payoutChild) return;
    const amount = parseFloat(payoutAmount);
    if (isNaN(amount) || amount <= 0) return;
    setPayoutBusy(true);
    const res = await fetch("/api/chores/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        child_id: payoutChild.user_id,
        amount,
        method: payoutMethod,
        note: payoutNote.trim() || null,
      }),
    });
    if (res.ok) {
      const j = await res.json();
      setPayments((prev) => [j.payment, ...prev]);
      // Hent fersk betalingsliste fra server
      fetch("/api/chores/payments").then((r) => r.ok ? r.json() : null).then((data) => { if (data) setPayments(data); }).catch(() => {});
      setPayoutChild(null);
    }
    setPayoutBusy(false);
  }

  // -------- SLETT BETALING --------
  async function deletePayment(id: string) {
    if (!window.confirm("Slette denne utbetalingen?")) return;
    setPayments((prev) => prev.filter((p) => p.id !== id));
    await fetch("/api/chores/payments/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
  }

  // -------- RENDER --------
  if (authed === null) {
    return (
      <div style={{ minHeight: "100vh", background: BG, color: TEXT, display: "flex", alignItems: "center", justifyContent: "center", gap: 12, fontFamily: "system-ui" }}>
        <div style={spinner} />
        <span>Laster…</span>
      </div>
    );
  }

  if (!authed) {
    return (
      <div style={{ minHeight: "100vh", background: BG, color: TEXT, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "system-ui" }}>
        <div style={{ textAlign: "center" }}>
          <p>Du må være innlogget for å bruke denne siden.</p>
          <a href="/login" style={{ color: ACCENT }}>Logg inn</a>
        </div>
      </div>
    );
  }

  return (
    <div style={{ fontFamily: "system-ui", background: BG, color: TEXT, minHeight: "100vh", padding: 12, maxWidth: 700, margin: "0 auto", boxSizing: "border-box" }}>
      {/* TOPP */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16, borderBottom: `1px solid ${BORDER}`, paddingBottom: 12, flexWrap: "wrap" }}>
        <a href="/" style={{ color: TEXT, textDecoration: "none", fontSize: 20, fontWeight: 700 }}>←</a>
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, flexGrow: 1 }}>Ukepenger</h1>
        <button
          onClick={refreshAll}
          disabled={refreshing}
          title="Oppdater"
          style={{ ...btn, padding: "6px 10px", fontSize: 16, opacity: refreshing ? 0.5 : 1 }}
        >
          {refreshing ? "…" : "↻"}
        </button>
      </div>

      {/* FANER (kun foreldre/admin) */}
      {isParentOrAdmin && (
        <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
          {(["tasks", "templates"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              style={{
                ...btn,
                background: tab === t ? ACCENT : "#1a1f2b",
                border: `1px solid ${tab === t ? ACCENT : "#4b5563"}`,
                fontWeight: tab === t ? 700 : 400,
                fontSize: 13,
                padding: "7px 12px",
              }}
            >
              {t === "tasks" ? "📋 Oppgaver" : "📝 Oppgavemaler"}
            </button>
          ))}
        </div>
      )}

      {/* UKE-NAVIGASJON */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
        <button onClick={() => setWeekStart((d) => addDays(d, -7))} style={btn}>←</button>
        <span style={{ fontWeight: 700 }}>Uke {weekNum}</span>
        <button onClick={() => addDays(weekStart, 7) && setWeekStart((d) => addDays(d, 7))} style={btn}>→</button>
        <button onClick={() => setWeekStart(startOfWeek(new Date()))} style={{ ...btn, marginLeft: "auto" }}>I dag</button>
        {isParentOrAdmin && tab === "tasks" && (
          <button onClick={() => openAssignModal()} style={btnAccent}>+ Ny oppgave</button>
        )}
      </div>

      {/* INNSTILLING: Krev godkjenning (kun foreldre/admin) */}
      {isParentOrAdmin && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16, padding: "8px 12px", borderRadius: 8, background: BG3, border: `1px solid ${BORDER}`, flexWrap: "wrap" }}>
          <span style={{ fontSize: 13, flex: 1 }}>Krev foreldregodkjenning</span>
          <button
            onClick={toggleRequireVerification}
            disabled={settingsBusy}
            style={{
              width: 44,
              height: 24,
              borderRadius: 999,
              border: "none",
              background: requireVerification ? ACCENT : "#4b5563",
              cursor: "pointer",
              position: "relative",
              transition: "background 0.2s",
              flexShrink: 0,
            }}
            title={requireVerification ? "Slå av godkjenning" : "Slå på godkjenning"}
          >
            <span style={{
              position: "absolute",
              top: 3,
              left: requireVerification ? 22 : 3,
              width: 18,
              height: 18,
              borderRadius: 999,
              background: "#fff",
              transition: "left 0.2s",
            }} />
          </button>
          <span style={{ fontSize: 12, opacity: 0.6, width: "100%" }}>
            {requireVerification
              ? "Barn merker oppgaven ferdig → foreldre godkjenner → pengene utbetales"
              : "Barn merker oppgaven ferdig → pengene utbetales automatisk"}
          </span>
        </div>
      )}

      {loading && (
        <div style={{ display: "flex", gap: 10, alignItems: "center", opacity: 0.7, marginBottom: 16 }}>
          <div style={spinner} /> Henter…
        </div>
      )}

      {/* ======== FORELDRE: OPPGAVEOVERSIKT ======== */}
      {isParentOrAdmin && tab === "tasks" && (
        <div style={{ display: "grid", gap: 20 }}>
          {children.length === 0 ? (
            <p style={{ opacity: 0.6 }}>Ingen barn registrert i familien ennå. Inviter noen med rolle «Barn» i admin-panelet.</p>
          ) : (
            children.map((child) => {
              const childAssignments = assignments.filter((a) => a.assigned_to === child.user_id);
              const thisWeek = earnedThisWeek(child.user_id);
              const total = totalEarned(child.user_id);
              const pending = pendingThisWeek(child.user_id);

              const paid = totalPaid(child.user_id);
              const remaining = remainingBalance(child.user_id);

              return (
                <div key={child.user_id} style={card}>
                  {/* Rad 1: Navn + Gi oppgave */}
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                    <div style={{ fontWeight: 700, fontSize: 16, flex: 1 }}>{child.display_name}</div>
                    <button
                      onClick={() => openAssignModal(undefined, child.user_id)}
                      style={{ ...btn, fontSize: 12, padding: "5px 10px", flexShrink: 0 }}
                    >
                      + Gi oppgave
                    </button>
                  </div>

                  {/* Rad 2: Saldo-stats */}
                  <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 10, fontSize: 13 }}>
                    <span style={{ color: ACCENT }}>Tjent denne uken: {thisWeek.toFixed(0)} kr</span>
                    {pending > 0 && <span style={{ color: WARN }}>Venter: {pending.toFixed(0)} kr</span>}
                    <span style={{ opacity: 0.6 }}>Totalt: {total.toFixed(0)} kr</span>
                    {paid > 0 && <span style={{ opacity: 0.6 }}>Utbetalt: {paid.toFixed(0)} kr</span>}
                    {remaining > 0 && <span style={{ fontWeight: 700, color: WARN }}>Tilgode: {remaining.toFixed(0)} kr</span>}
                  </div>

                  {/* Rad 3: Utbetalingsknapper (kun om tilgode > 0) */}
                  {remaining > 0 && (
                    <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
                      {child.vipps_number && (
                        <button
                          onClick={() => payViaVipps(child)}
                          title={`Åpner Vipps og registrerer ${remaining.toFixed(0)} kr til ${child.vipps_number}`}
                          style={{ ...btnAccent, fontSize: 13 }}
                        >
                          💸 Vipps {remaining.toFixed(0)} kr
                        </button>
                      )}
                      <button
                        onClick={() => openPayoutModal(child)}
                        style={{ ...btn, fontSize: 13 }}
                      >
                        💵 {child.vipps_number ? "Annen måte" : "Registrer utbetaling"}
                      </button>
                    </div>
                  )}
                  {remaining === 0 && total > 0 && paid > 0 && (
                    <div style={{ fontSize: 12, opacity: 0.5, marginBottom: 6 }}>Alt utbetalt ✓</div>
                  )}

                  {/* Betalingshistorikk */}
                  {payments.filter((p) => p.child_id === child.user_id).length > 0 && (
                    <div style={{ marginBottom: 10 }}>
                      <div style={{ fontSize: 11, opacity: 0.5, marginBottom: 4, textTransform: "uppercase", letterSpacing: 1 }}>Betalingshistorikk</div>
                      {payments.filter((p) => p.child_id === child.user_id).map((p) => (
                        <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, padding: "3px 0", borderBottom: `1px solid ${BORDER}` }}>
                          <span style={{ opacity: 0.5 }}>{new Date(p.paid_at).toLocaleDateString("nb-NO")}</span>
                          <span style={{ flex: 1 }}>{p.method === "vipps" ? "📱 Vipps" : p.method === "cash" ? "💵 Kontant" : "📌 Annen"}</span>
                          <span style={{ fontWeight: 600 }}>{p.amount.toFixed(0)} kr</span>
                          <button
                            onClick={() => deletePayment(p.id)}
                            style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 14, padding: "0 2px", lineHeight: 1 }}
                            title="Slett betaling"
                          >×</button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Oppgaveliste */}
                  {childAssignments.length === 0 ? (
                    <p style={{ opacity: 0.5, fontSize: 13, margin: 0 }}>Ingen oppgaver denne uken.</p>
                  ) : (
                    <div style={{ display: "grid", gap: 6 }}>
                      {childAssignments.map((a) => (
                        <div
                          key={a.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            padding: "8px 10px",
                            borderRadius: 8,
                            background: a.verified_at ? "#0f2a1a" : a.done_at ? "#1a1f10" : BG3,
                            border: `1px solid ${a.verified_at ? "#1a4731" : a.done_at ? "#2d3016" : BORDER}`,
                            opacity: busyId === a.id ? 0.6 : 1,
                          }}
                        >
                          {/* Status-badge */}
                          <span style={{ fontSize: 16, flexShrink: 0 }}>
                            {a.verified_at ? "✅" : a.done_at ? "⏳" : "⬜"}
                          </span>
                          <span style={{ flex: 1, fontSize: 14, textDecoration: a.verified_at ? "line-through" : "none", opacity: a.verified_at ? 0.6 : 1 }}>
                            {a.title}
                          </span>
                          <span style={{ fontSize: 13, fontWeight: 600, color: a.verified_at ? ACCENT : TEXT }}>
                            {a.value.toFixed(0)} kr
                          </span>
                          {/* Verifiser-knapp (kun om barnet har huket av og ikke allerede godkjent) */}
                          {a.done_at && !a.verified_at && (
                            <button
                              onClick={() => verifyAssignment(a)}
                              disabled={busyId === a.id}
                              style={{ ...btnAccent, fontSize: 12, padding: "4px 10px" }}
                            >
                              Godkjenn
                            </button>
                          )}
                          {/* Avslå-knapp (kun om barnet har huket av og oppgaven IKKE er godkjent) */}
                          {a.done_at && !a.verified_at && (
                            <button
                              onClick={() => rejectAssignment(a)}
                              disabled={busyId === a.id}
                              style={{ ...btnDanger, fontSize: 12, padding: "4px 10px" }}
                            >
                              Avslå
                            </button>
                          )}
                          <button
                            onClick={() => deleteAssignment(a.id)}
                            style={{ background: "none", border: "none", color: "#6b7280", cursor: "pointer", fontSize: 16, padding: "2px 4px", lineHeight: 1 }}
                            title="Slett"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ======== FORELDRE: OPPGAVEMALER ======== */}
      {isParentOrAdmin && tab === "templates" && (
        <div>
          <div style={{ marginBottom: 16 }}>
            <button onClick={() => setShowTemplateForm((v) => !v)} style={btnAccent}>
              {showTemplateForm ? "Avbryt" : "+ Ny mal"}
            </button>
          </div>

          {showTemplateForm && (
            <form onSubmit={addTemplate} style={{ ...card, marginBottom: 20, display: "grid", gap: 10 }}>
              <input
                value={newTemplateTitle}
                onChange={(e) => setNewTemplateTitle(e.target.value)}
                placeholder="Navn på oppgave (f.eks. Rydde rommet)"
                style={inputStyle}
                required
                autoFocus
              />
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={newTemplateValue}
                  onChange={(e) => setNewTemplateValue(e.target.value)}
                  placeholder="Standardverdi (kr)"
                  style={{ ...inputStyle, width: 160 }}
                />
                <span style={{ opacity: 0.6, fontSize: 13 }}>kr (kan overstyres ved tildeling)</span>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="submit" style={btnAccent}>Lagre mal</button>
                <button type="button" onClick={() => setShowTemplateForm(false)} style={btn}>Avbryt</button>
              </div>
            </form>
          )}

          {templates.length === 0 ? (
            <p style={{ opacity: 0.6 }}>Ingen maler ennå. Opprett gjenbrukbare oppgaver her.</p>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {templates.map((t) => (
                <div key={t.id} style={{ ...card, display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ flex: 1, fontWeight: 600, fontSize: 15 }}>{t.title}</span>
                  <span style={{ fontSize: 13, opacity: 0.7 }}>{t.default_value.toFixed(0)} kr</span>
                  <button
                    onClick={() => { openAssignModal(t.id); setTab("tasks"); }}
                    style={{ ...btnAccent, fontSize: 12, padding: "5px 10px" }}
                  >
                    Tildel
                  </button>
                  <button
                    onClick={() => deleteTemplate(t.id)}
                    style={{ ...btnDanger, fontSize: 12, padding: "5px 10px" }}
                  >
                    Slett
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ======== BARN: MINE OPPGAVER ======== */}
      {isChild && (
        <div>
          {/* Saldo-kort */}
          <div style={{ ...card, marginBottom: 20, background: BG3 }}>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>Min saldo</div>
            <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontSize: 12, opacity: 0.6, marginBottom: 2 }}>Tjent denne uken</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: ACCENT }}>
                  {userId ? earnedThisWeek(userId).toFixed(0) : "0"} kr
                </div>
              </div>
              {userId && pendingThisWeek(userId) > 0 && (
                <div>
                  <div style={{ fontSize: 12, opacity: 0.6, marginBottom: 2 }}>Venter godkjenning</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: WARN }}>
                    {pendingThisWeek(userId).toFixed(0)} kr
                  </div>
                </div>
              )}
              <div>
                <div style={{ fontSize: 12, opacity: 0.6, marginBottom: 2 }}>Totalt tjent</div>
                <div style={{ fontSize: 22, fontWeight: 700 }}>
                  {userId ? totalEarned(userId).toFixed(0) : "0"} kr
                </div>
              </div>
              {userId && totalPaid(userId) > 0 && (
                <div>
                  <div style={{ fontSize: 12, opacity: 0.6, marginBottom: 2 }}>Utbetalt</div>
                  <div style={{ fontSize: 22, fontWeight: 700, opacity: 0.6 }}>
                    {totalPaid(userId).toFixed(0)} kr
                  </div>
                </div>
              )}
              {userId && remainingBalance(userId) > 0 && (
                <div>
                  <div style={{ fontSize: 12, opacity: 0.6, marginBottom: 2 }}>Tilgode</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: WARN }}>
                    {remainingBalance(userId).toFixed(0)} kr
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Oppgaveliste */}
          {loading ? (
            <div style={{ display: "flex", gap: 10, alignItems: "center", opacity: 0.7 }}>
              <div style={spinner} /> Henter…
            </div>
          ) : assignments.filter((a) => a.assigned_to === userId).length === 0 ? (
            <p style={{ opacity: 0.6 }}>Ingen oppgaver denne uken. 🎉</p>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {assignments
                .filter((a) => a.assigned_to === userId)
                .map((a) => (
                  <div
                    key={a.id}
                    style={{
                      ...card,
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      background: a.verified_at ? "#0f2a1a" : a.done_at ? "#1a1f10" : BG2,
                      border: `1px solid ${a.verified_at ? "#1a4731" : a.done_at ? "#2d3016" : BORDER}`,
                      opacity: busyId === a.id ? 0.6 : 1,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={!!a.done_at}
                      disabled={!!a.verified_at || busyId === a.id}
                      onChange={() => toggleDone(a)}
                      style={{ width: 20, height: 20, accentColor: ACCENT, flexShrink: 0, cursor: a.verified_at ? "default" : "pointer" }}
                    />
                    <span style={{ flex: 1, fontSize: 15, textDecoration: a.verified_at ? "line-through" : "none", opacity: a.verified_at ? 0.6 : 1 }}>
                      {a.title}
                    </span>
                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <div style={{ fontWeight: 700, color: a.verified_at ? ACCENT : TEXT }}>
                        {a.value.toFixed(0)} kr
                      </div>
                      <div style={{ fontSize: 11, opacity: 0.6 }}>
                        {a.verified_at ? "✅ Godkjent" : a.done_at ? "⏳ Venter" : "⬜ Ikke gjort"}
                      </div>
                      {/* Angre-knapp: barn kan angre ferdigmarkering hvis ikke godkjent ennå */}
                      {a.done_at && !a.verified_at && (
                        <button
                          onClick={() => toggleDone(a)}
                          disabled={busyId === a.id}
                          style={{ fontSize: 11, background: "none", border: "none", color: "#9ca3af", cursor: "pointer", padding: "2px 0", textDecoration: "underline" }}
                        >
                          Angre
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Fallback for member-rolle */}
      {role === "member" && (
        <p style={{ opacity: 0.6 }}>Du har ikke tilgang til ukepenger-funksjonen. Kontakt en admin for å få tildelt rollen «Foreldre» eller «Barn».</p>
      )}

      {/* ======== VIPPS-HINT: Send via Vipps og bekreft betaling ======== */}
      {vippsHint && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}
          onClick={() => setVippsHint(null)}
        >
          <div style={{ background: BG2, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 24, maxWidth: 340, width: "90%", textAlign: "center" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 32, marginBottom: 8 }}>📱</div>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>Betal via Vipps</div>
            <div style={{ fontSize: 13, opacity: 0.6, marginBottom: 16 }}>{vippsHint.amount} kr til {vippsHint.name}</div>
            <div style={{ background: BG3, border: `1px solid ${BORDER}`, borderRadius: 10, padding: "12px 16px", marginBottom: 8 }}>
              <div style={{ fontSize: 12, opacity: 0.6, marginBottom: 4 }}>Vipps-nummer (kopiert)</div>
              <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: 2, color: ACCENT }}>{vippsHint.number}</div>
            </div>
            <div style={{ fontSize: 12, opacity: 0.5, marginBottom: 16 }}>
              Nummeret er kopiert til utklippstavlen.<br />Åpne Vipps, lim inn nummeret og betal.
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "center", marginBottom: 8 }}>
              <a
                href="vipps://"
                style={{ ...btn, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 14 }}
              >
                Åpne Vipps
              </a>
            </div>
            <div style={{ borderTop: `1px solid ${BORDER}`, paddingTop: 16, marginTop: 8 }}>
              <div style={{ fontSize: 12, opacity: 0.6, marginBottom: 10 }}>
                Klikk her når betalingen er gjennomført:
              </div>
              <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                <button
                  onClick={confirmVippsPayment}
                  disabled={vippsConfirmBusy}
                  style={{ ...btnAccent, fontSize: 14 }}
                >
                  {vippsConfirmBusy ? "Registrerer…" : "✓ Betaling gjennomført"}
                </button>
                <button onClick={() => setVippsHint(null)} style={{ ...btn, fontSize: 13 }}>Avbryt</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======== MODAL: Registrer utbetaling ======== */}
      {payoutChild && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}
          onClick={(e) => { if (e.target === e.currentTarget) setPayoutChild(null); }}
        >
          <div style={{ background: BG2, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 20, maxWidth: 380, width: "90%" }}>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>Registrer utbetaling</div>
            <div style={{ fontSize: 13, opacity: 0.6, marginBottom: 16 }}>til {payoutChild.display_name}</div>
            <form onSubmit={submitPayout} style={{ display: "grid", gap: 12 }}>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Beløp (kr)</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  placeholder="0"
                  style={inputStyle}
                  required
                  autoFocus
                />
              </label>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Betalingsmåte</span>
                <select
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value as "vipps" | "cash" | "other")}
                  style={inputStyle}
                >
                  <option value="cash">💵 Kontant</option>
                  <option value="vipps">📱 Vipps</option>
                  <option value="other">📌 Annen måte</option>
                </select>
              </label>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Merknad (valgfritt)</span>
                <input
                  value={payoutNote}
                  onChange={(e) => setPayoutNote(e.target.value)}
                  placeholder="f.eks. for uke 8"
                  style={inputStyle}
                />
              </label>
              {payoutMethod === "vipps" && payoutChild.vipps_number && (
                <div style={{ fontSize: 12, padding: "8px 10px", borderRadius: 8, background: BG3, border: `1px solid ${BORDER}` }}>
                  Vipps-nummer: <strong>{payoutChild.vipps_number}</strong>
                  <a href="vipps://" style={{ marginLeft: 10, color: ACCENT, fontSize: 12 }}>Åpne Vipps →</a>
                </div>
              )}
              <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                <button type="submit" disabled={payoutBusy} style={btnAccent}>
                  {payoutBusy ? "Lagrer…" : "Registrer"}
                </button>
                <button type="button" onClick={() => setPayoutChild(null)} style={btn}>Avbryt</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======== MODAL: Tildel oppgave ======== */}
      {showAssignModal && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowAssignModal(false); }}
        >
          <div style={{ background: BG2, border: `1px solid ${BORDER}`, borderRadius: 14, padding: 20, maxWidth: 400, width: "90%", maxHeight: "80vh", overflowY: "auto" }}>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 14 }}>Tildel oppgave</div>
            <form onSubmit={submitAssignment} style={{ display: "grid", gap: 12 }}>

              {/* Velg fra mal ELLER egendefinert */}
              {templates.length > 0 && (
                <label style={{ display: "grid", gap: 4 }}>
                  <span style={{ fontSize: 13, opacity: 0.7 }}>Velg fra mal (valgfritt)</span>
                  <select
                    value={assignFromTemplate}
                    onChange={(e) => {
                      const tpl = templates.find((t) => t.id === e.target.value);
                      setAssignFromTemplate(e.target.value);
                      if (tpl) { setAssignTitle(tpl.title); setAssignValue(String(tpl.default_value)); }
                      else { setAssignTitle(""); setAssignValue(""); }
                    }}
                    style={{ ...inputStyle }}
                  >
                    <option value="">— Egendefinert oppgave —</option>
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>{t.title} ({t.default_value.toFixed(0)} kr)</option>
                    ))}
                  </select>
                </label>
              )}

              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Oppgave</span>
                <input
                  value={assignTitle}
                  onChange={(e) => setAssignTitle(e.target.value)}
                  placeholder="Hva skal gjøres?"
                  style={inputStyle}
                  required
                  autoFocus={templates.length === 0}
                />
              </label>

              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ fontSize: 13, opacity: 0.7 }}>Verdi (kr)</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={assignValue}
                  onChange={(e) => setAssignValue(e.target.value)}
                  placeholder="0"
                  style={{ ...inputStyle }}
                  required
                />
              </label>

              {children.length > 0 && (
                <label style={{ display: "grid", gap: 4 }}>
                  <span style={{ fontSize: 13, opacity: 0.7 }}>Tildel til</span>
                  <select
                    value={assignTo}
                    onChange={(e) => setAssignTo(e.target.value)}
                    style={inputStyle}
                    required
                  >
                    {children.map((c) => (
                      <option key={c.user_id} value={c.user_id}>{c.display_name}</option>
                    ))}
                  </select>
                </label>
              )}

              <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                <button type="submit" style={btnAccent}>Tildel</button>
                <button type="button" onClick={() => setShowAssignModal(false)} style={btn}>Avbryt</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
