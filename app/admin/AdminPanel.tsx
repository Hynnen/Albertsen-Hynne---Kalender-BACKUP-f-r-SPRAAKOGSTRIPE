// app/admin/AdminPanel.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";

type CalendarRow = {
  id: string;
  summary: string;
  created_at: string;
  sort_order?: number | null;
  owner_user_id?: string | null;
};

type FamilyRole = "admin" | "member" | "parent" | "child";

type Member = {
  user_id: string;
  role: FamilyRole;
  created_at: string;
  email: string | null;
  display_name?: string | null;
  username?: string | null;
  vipps_number?: string | null;
  calendar?: { id: string; summary: string } | null;
  can_propose_chores?: boolean;
  last_seen_at?: string | null;
};

type Invite = {
  id: string;
  email: string;
  role: FamilyRole;
  status: "pending" | "accepted" | "revoked" | "expired";
  token: string;
  created_at: string;
  expires_at: string;
  accepted_at: string | null;
};

export default function AdminPanel() {
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [calendars, setCalendars] = useState<CalendarRow[]>([]);
  const [calBusy, setCalBusy] = useState(false);
  const [calOrderDraft, setCalOrderDraft] = useState<CalendarRow[] | null>(null);
  const [savingCalOrder, setSavingCalOrder] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [calSummary, setCalSummary] = useState("");

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<FamilyRole>("member");
  const [lastInviteUrl, setLastInviteUrl] = useState<string | null>(null);
  const [familyName, setFamilyName] = useState<string>("");
  const [familyBusy, setFamilyBusy] = useState(false);

  // Barnekonto
  const [childName, setChildName] = useState("");
  const [childUsername, setChildUsername] = useState("");
  const [childPassword, setChildPassword] = useState("");
  const [createChildBusy, setCreateChildBusy] = useState(false);
  const [createChildError, setCreateChildError] = useState<string | null>(null);
  const [createChildSuccess, setCreateChildSuccess] = useState<string | null>(null);

  // Nullstill passord
  const [resetPasswordId, setResetPasswordId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("");
  const [resetPasswordBusy, setResetPasswordBusy] = useState(false);

  // Kalender-tilknytning i barnekonto-skjema
  const [childCalendarOption, setChildCalendarOption] = useState("none");
  const [childCalendarName, setChildCalendarName] = useState("");

  // Kalender-tilknytning i invite-skjema
  const [inviteCalendarOption, setInviteCalendarOption] = useState("none");
  const [inviteCalendarName, setInviteCalendarName] = useState("");

  // Endre eier på kalender (inline i kalenderlisten)
  const [editOwnerCalId, setEditOwnerCalId] = useState<string | null>(null);
  const [editOwnerUserId, setEditOwnerUserId] = useState("");
  const [editOwnerBusy, setEditOwnerBusy] = useState(false);

  // Endre kalender på bruker (inline i medlemslisten)
  const [editMemberCalUserId, setEditMemberCalUserId] = useState<string | null>(null);
  const [editMemberCalId, setEditMemberCalId] = useState("");
  const [editMemberCalBusy, setEditMemberCalBusy] = useState(false);

  // Endre Vipps-nummer på bruker (inline i medlemslisten)
  const [editVippsUserId, setEditVippsUserId] = useState<string | null>(null);
  const [editVippsValue, setEditVippsValue] = useState("");
  const [editVippsBusy, setEditVippsBusy] = useState(false);
  const [proposeBusyId, setProposeBusyId] = useState<string | null>(null);

  // Detail-modaler for lister
  const [selectedInviteId, setSelectedInviteId] = useState<string | null>(null);
  const [selectedCalId, setSelectedCalId] = useState<string | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);

  // Slett medlem
  const [deleteMemberId, setDeleteMemberId] = useState<string | null>(null);
  const [deleteMemberCalChoice, setDeleteMemberCalChoice] = useState<"keep" | "delete">("keep");
  const [deleteMemberBusy, setDeleteMemberBusy] = useState(false);

  // Slett familie
  const [showDeleteFamily, setShowDeleteFamily] = useState(false);
  const [deleteFamilyConfirm, setDeleteFamilyConfirm] = useState("");
  const [deleteFamilyBusy, setDeleteFamilyBusy] = useState(false);
  const [deleteFamilyError, setDeleteFamilyError] = useState<string | null>(null);

  // Abonnementsstatus
  const [isFreemium, setIsFreemium] = useState(false);

  // Tilbakemeldinger (kun for superadmin)
  type FeedbackItem = { id: string; type: string; subject: string | null; message: string; email: string | null; page_url: string | null; created_at: string };
  const [feedbackItems, setFeedbackItems] = useState<FeedbackItem[]>([]);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackAllowed, setFeedbackAllowed] = useState(false);
  const [expandedFeedbackId, setExpandedFeedbackId] = useState<string | null>(null);

  async function loadFamily() {
    const r = await fetch("/api/admin/family");
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j?.error ?? "Failed to load family");
    setFamilyName(j?.family?.name ?? "");
  }

  async function updateCalendarOrder(calendarId: string, sortOrder: number) {
    const r = await fetch("/api/admin/calendars/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ calendarId, sortOrder }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j?.error ?? "Failed to update order");
  }

    async function normalizeCalendarOrders() {
    setCalBusy(true);
    setError(null);

      try {
        // sorter stabilt: null sist
        const sorted = [...calendars].sort((a, b) => {
          const ao = a.sort_order ?? 999999;
          const bo = b.sort_order ?? 999999;
          if (ao !== bo) return ao - bo;
          return (a.summary ?? "").localeCompare(b.summary ?? "");
        });

        // skriv tilbake 10,20,30...
        for (let i = 0; i < sorted.length; i++) {
          const c = sorted[i];
          const newOrder = (i + 1) * 10;
          await updateCalendarOrder(c.id, newOrder);
        }

        await loadCalendars();
      } catch (e: any) {
        setError(e?.message ?? "Kunne ikke normalisere rekkefølge.");
      } finally {
        setCalBusy(false);
      }
  }


  function moveCalendarDraft(idx: number, direction: "up" | "down") {
    const base = calOrderDraft ?? calendars;
    const next = [...base];
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
    setCalOrderDraft(next);
  }

  async function saveCalOrder() {
    if (!calOrderDraft) return;
    setSavingCalOrder(true);
    setError(null);
    try {
      for (let i = 0; i < calOrderDraft.length; i++) {
        await updateCalendarOrder(calOrderDraft[i].id, (i + 1) * 10);
      }
      await loadCalendars();
      setCalOrderDraft(null);
    } catch (e: any) { setError(e?.message ?? "Feil"); } finally { setSavingCalOrder(false); }
  }

  async function saveFamilyName() {
    const name = familyName.trim();
    if (!name) return setError("Familienavn kan ikke være tomt.");

    setFamilyBusy(true);
    setError(null);
    const r = await fetch("/api/admin/family/update-name", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const j = await r.json().catch(() => ({}));
    setFamilyBusy(false);

    if (!r.ok) return setError(j?.error ?? "Failed to update family name");
  }

  
    function fmtIso(dt: string) {
    // Stabil på server/klient
    const iso = new Date(dt).toISOString(); // 2025-12-17T12:34:56.789Z
    return iso.slice(0, 16).replace("T", " ") + "Z"; // 2025-12-17 12:34Z
    }

  async function loadMembers() {
    const r = await fetch("/api/admin/members");
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j?.error ?? "Failed to load members");
    setMembers(j.members ?? []);
  }
    async function cancelInvite(id: string) {
    setError(null);
    setBusyId(id);

    const r = await fetch("/api/admin/invites/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });

    const j = await r.json().catch(() => ({}));
    setBusyId(null);

    if (!r.ok) return setError(j?.error ?? "Failed to cancel invite");

    await loadInvites(); // du har allerede denne
  }

  async function loadCalendars() {
    const r = await fetch("/api/admin/calendars/list");
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j?.error ?? "Failed to load calendars");
    setCalendars(j.calendars ?? []);
  }
async function deleteCalendar(calendarId: string, summary?: string) {
  if (!confirm(`Slett kalender "${summary ?? calendarId}"?\n\n(Dette kan også slette tilhørende hendelser hvis du velger det.)`)) {
    return;
  }

  setCalBusy(true);
  try {
    let r = await fetch("/api/admin/calendars/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ calendarId }),
    });

    // Hvis kalenderen har events → tilby “force”
    if (r.status === 409) {
      const j = await r.json().catch(() => ({}));
      const msg = String(j?.error ?? "Kalenderen har hendelser.");
      const ok = confirm(`${msg}\n\nVil du slette kalenderen OG alle hendelser i den?`);
      if (!ok) return;

      r = await fetch("/api/admin/calendars/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ calendarId, force: true }),
      });
    }

    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j?.error ?? "Failed to delete calendar");

    await loadCalendars();
  } catch (e: any) {
    alert(e?.message ?? "Noe gikk galt ved sletting.");
  } finally {
    setCalBusy(false);
  }
}
const [editCalId, setEditCalId] = useState<string | null>(null);
const [editCalSummary, setEditCalSummary] = useState("");

function getCalName(c: any) {
  return (c?.summary ?? c?.title ?? "").toString();
}

async function startEditCalendar(c: CalendarRow) {
  setEditCalId(c.id);
  setEditCalSummary(getCalName(c));
}

async function saveCalendarName(calendarId: string) {
  const summary = editCalSummary.trim();
  if (!summary) {
    setError("Navn kan ikke være tomt.");
    return;
  }

  setCalBusy(true);
  setError(null);
  try {
    const r = await fetch("/api/admin/calendars/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ calendarId, summary }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j?.error ?? "Failed to update calendar");

    setEditCalId(null);
    setEditCalSummary("");
    await loadCalendars();
  } catch (e: any) {
    setError(e?.message ?? "Kunne ikke oppdatere kalender.");
  } finally {
    setCalBusy(false);
  }
}

 async function createCalendar(e: React.FormEvent) {
  e.preventDefault();
  setError(null);

  const summary = calSummary.trim();
  if (!summary) return setError("Skriv inn navn på kalender.");

  setCalBusy(true);
  const r = await fetch("/api/admin/calendars/create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ summary }), // ✅ VIKTIG
  });
  const j = await r.json().catch(() => ({}));
  setCalBusy(false);

  if (!r.ok) return setError(j?.error ?? "Failed to create calendar");

  setCalSummary("");
  await loadCalendars();
}

  async function loadInvites() {
    const r = await fetch("/api/admin/invites/list");
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j?.error ?? "Failed to load invites");
    setInvites(j.invites ?? []);
  }

  async function createChild(e: React.FormEvent) {
    e.preventDefault();
    setCreateChildError(null);
    setCreateChildSuccess(null);
    setCreateChildBusy(true);

    const r = await fetch("/api/admin/create-child", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        display_name: childName,
        username: childUsername,
        password: childPassword,
        calendarOption: childCalendarOption,
        calendarName: childCalendarName || childName,
      }),
    });

    const j = await r.json().catch(() => ({}));
    setCreateChildBusy(false);

    if (!r.ok) {
      setCreateChildError(j?.error ?? "Kunne ikke opprette konto");
      return;
    }

    setMembers((prev) => [...prev, j.member]);
    // Oppdater kalender-listen hvis ny kalender ble opprettet
    if (j.member?.calendar) await loadCalendars();
    setCreateChildSuccess(`Konto opprettet! Brukernavn: ${j.member.username}`);
    setChildName("");
    setChildUsername("");
    setChildPassword("");
    setChildCalendarOption("none");
    setChildCalendarName("");
  }

  async function resetChildPassword(userId: string) {
    setResetPasswordBusy(true);
    const r = await fetch("/api/admin/reset-child-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, newPassword: resetPasswordValue }),
    });
    const j = await r.json().catch(() => ({}));
    setResetPasswordBusy(false);

    if (!r.ok) {
      setError(j?.error ?? "Kunne ikke nullstille passord");
      return;
    }

    setResetPasswordId(null);
    setResetPasswordValue("");
  }

  async function loadFeedback() {
    setFeedbackLoading(true);
    const r = await fetch("/api/admin/feedback");
    if (r.ok) {
      setFeedbackAllowed(true);
      setFeedbackItems(await r.json());
    } else {
      setFeedbackAllowed(false);
    }
    setFeedbackLoading(false);
  }

  async function deleteFeedback(id: string) {
    await fetch("/api/admin/feedback", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setFeedbackItems((prev) => prev.filter((f) => f.id !== id));
    if (expandedFeedbackId === id) setExpandedFeedbackId(null);
  }

  async function loadAll() {
    setError(null);
    try {
      await Promise.all([loadFamily(), loadMembers(), loadInvites(), loadCalendars(), loadFeedback()]);
      fetch("/api/billing/status").then(r => r.ok ? r.json() : null).then(j => {
        if (j) setIsFreemium(!["trialing","active","past_due","gifted"].includes(j.status));
      }).catch(() => {});
    } catch (e: any) {
      setError(e?.message ?? "Load failed");
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function setRole(userId: string, role: FamilyRole) {
    setBusyId(userId);
    setError(null);

    const r = await fetch("/api/admin/members/role", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, role }),
    });

    const j = await r.json().catch(() => ({}));
    setBusyId(null);

    if (!r.ok) return setError(j?.error ?? "Failed to update role");

    setMembers((prev) => prev.map((m) => (m.user_id === userId ? { ...m, role } : m)));
  }

  async function createInvite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLastInviteUrl(null);
    setInviteBusy(true);

    const r = await fetch("/api/admin/invites/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: inviteEmail,
        role: inviteRole,
        calendarOption: inviteCalendarOption,
        calendarName: inviteCalendarName,
      }),
    });

    const j = await r.json().catch(() => ({}));
    setInviteBusy(false);

    if (!r.ok) {
      setError(j?.error ?? "Failed to create invite");
      return;
    }

    const signupUrl = j?.signupUrl as string | undefined;
    if (signupUrl) {
      setLastInviteUrl(signupUrl);
    }

    setInviteEmail("");
    setInviteCalendarOption("none");
    setInviteCalendarName("");
    if (inviteCalendarOption === "new") await loadCalendars();
    await loadInvites();
  }

  async function setCalendarOwner(calendarId: string, userId: string | null) {
    setEditOwnerBusy(true);
    const r = await fetch("/api/admin/calendars/set-owner", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ calendarId, userId }),
    });
    setEditOwnerBusy(false);
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      setError(j?.error ?? "Kunne ikke endre eier");
      return;
    }
    setCalendars((prev) => prev.map((c) => c.id === calendarId ? { ...c, owner_user_id: userId } : c));
    setMembers((prev) => prev.map((m) => {
      if (userId && m.user_id === userId) return { ...m, calendar: { id: calendarId, summary: calendars.find(c => c.id === calendarId)?.summary ?? "" } };
      if (m.calendar?.id === calendarId) return { ...m, calendar: null };
      return m;
    }));
    setEditOwnerCalId(null);
    setEditOwnerUserId("");
  }

  async function saveVippsNumber(userId: string) {
    setEditVippsBusy(true);
    const r = await fetch("/api/admin/members/set-vipps", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, vippsNumber: editVippsValue }),
    });
    setEditVippsBusy(false);
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      setError(j?.error ?? "Kunne ikke lagre Vipps-nummer");
      return;
    }
    setMembers((prev) => prev.map((m) => m.user_id === userId ? { ...m, vipps_number: editVippsValue || null } : m));
    setEditVippsUserId(null);
    setEditVippsValue("");
  }

  async function toggleCanPropose(userId: string, current: boolean) {
    setProposeBusyId(userId);
    const r = await fetch("/api/admin/members/set-propose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, canPropose: !current }),
    });
    setProposeBusyId(null);
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      setError(j?.error ?? "Kunne ikke endre tillatelse");
      return;
    }
    setMembers((prev) => prev.map((m) => m.user_id === userId ? { ...m, can_propose_chores: !current } : m));
  }

  async function setMemberCalendar(userId: string, calendarId: string | null) {
    setEditMemberCalBusy(true);
    const r = await fetch("/api/admin/calendars/set-owner", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ calendarId: calendarId ?? editMemberCalId, userId: calendarId === null ? null : userId }),
    });
    setEditMemberCalBusy(false);
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      setError(j?.error ?? "Kunne ikke endre kalender");
      return;
    }
    // Reloader for å få konsistent state
    await Promise.all([loadMembers(), loadCalendars()]);
    setEditMemberCalUserId(null);
    setEditMemberCalId("");
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // fallback
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
  }

  return (
  <div style={{ padding: 16, maxWidth: 980, margin: "0 auto" }}>
    <div style={{ marginBottom: 16, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <button
        onClick={loadAll}
        title="Oppdater alt"
        style={{ padding: "8px 12px", borderRadius: 999, border: "1px solid #4b5563", background: "#1a1f2b", color: "#e6edf3", cursor: "pointer", fontSize: 16 }}
      >
        ↻
      </button>
    </div>
    <h1>Admin</h1>

    <div style={{ marginTop: 10, padding: 12, border: "1px solid #333", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>Familie</h2>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
        <label style={{ display: "grid", gap: 6 }}>
          Navn
          <input
            value={familyName}
            onChange={(e) => setFamilyName(e.target.value)}
            style={{ padding: 10, minWidth: 260 }}
            placeholder="Familienavn"
          />
        </label>

        <button onClick={saveFamilyName} disabled={familyBusy} style={{ padding: 10 }}>
          {familyBusy ? "Lagrer…" : "Lagre navn"}
        </button>
      </div>
    </div>

    <p style={{ opacity: 0.8 }}>
      Medlemmer i familien + invitasjoner. Invitasjon sendes på e-post. Mottaker setter passord selv og kobles til
      familien.
    </p>

    {error && (
      <div style={{ margin: "12px 0", padding: 12, border: "1px solid #ef4444", borderRadius: 8 }}>{error}</div>
    )}

    {/* CALENDARS */}
      <div style={{ marginTop: 16, padding: 12, border: "1px solid #333", borderRadius: 12 }}>
        <h2 style={{ marginTop: 0 }}>Kalendere</h2>
        {isFreemium && calendars.length > 1 && (
          <div style={{ marginBottom: 12, padding: "10px 14px", border: "1px solid #92400e", borderRadius: 8, background: "#1c1008", fontSize: 13, color: "#fbbf24" }}>
            <strong>Obs:</strong> Du har {calendars.length} kalendere, men gratis-planen viser kun 1. De andre er skjult i kalendervisningen.{" "}
            <a href="/billing" style={{ color: "#52b375", textDecoration: "none" }}>Oppgrader for å bruke alle →</a>
          </div>
        )}

        <button
          type="button"
          onClick={normalizeCalendarOrders}
          disabled={calBusy}
          style={{ padding: 10, marginBottom: 10 }}
          title="Setter sort_order til 10,20,30... etter gjeldende rekkefølge"
        >
          Normaliser rekkefølge (10,20,30…)
        </button>
        <form
          onSubmit={createCalendar}
          style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}
        >
          <label style={{ display: "grid", gap: 6 }}>
            Ny kalender (navn)
            <input
              value={calSummary}
              onChange={(e) => setCalSummary(e.target.value)}
              placeholder="F.eks. Martine / Diverse"
              style={{ padding: 10, minWidth: 260 }}
            />
          </label>

          <button type="submit" disabled={calBusy} style={{ padding: 10 }}>
            {calBusy ? "Oppretter…" : "Opprett kalender"}
          </button>
        </form>

        <h3 style={{ marginTop: 16 }}>Kalenderliste</h3>

        {calOrderDraft && (
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            <button onClick={saveCalOrder} disabled={savingCalOrder} style={{ padding: "7px 14px" }}>
              {savingCalOrder ? "Lagrer…" : "Lagre rekkefølge"}
            </button>
            <button onClick={() => setCalOrderDraft(null)} disabled={savingCalOrder} style={{ padding: "7px 14px" }}>
              Avbryt
            </button>
          </div>
        )}

        <div style={{ border: "1px solid #333", borderRadius: 8, overflow: "hidden" }}>
          {(calOrderDraft ?? calendars).map((c, idx, displayList) => {
            const name = String((c as any).summary ?? (c as any).title ?? "");
            return (
              <div
                key={c.id}
                style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", borderBottom: "1px solid #222" }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveCalendarDraft(idx, "up")}
                    style={{ padding: "2px 6px", fontSize: 11, lineHeight: 1, opacity: idx === 0 ? 0.3 : 1 }}
                  >↑</button>
                  <button
                    type="button"
                    disabled={idx === displayList.length - 1}
                    onClick={() => moveCalendarDraft(idx, "down")}
                    style={{ padding: "2px 6px", fontSize: 11, lineHeight: 1, opacity: idx === displayList.length - 1 ? 0.3 : 1 }}
                  >↓</button>
                </div>
                <span
                  style={{ flex: 1, fontSize: 14, cursor: "pointer" }}
                  onClick={() => setSelectedCalId(c.id)}
                >{name || <span style={{ opacity: 0.5 }}>—</span>}</span>
                <span style={{ fontSize: 13, opacity: 0.6, flexShrink: 0 }}>#{calOrderDraft ? idx + 1 : ((c as any).sort_order ?? "—")}</span>
                <span style={{ opacity: 0.4, fontSize: 16, cursor: "pointer" }} onClick={() => setSelectedCalId(c.id)}>›</span>
              </div>
            );
          })}
          {!calendars.length && (
            <div style={{ padding: "10px 14px", opacity: 0.7, fontSize: 14 }}>Ingen kalendere ennå.</div>
          )}
        </div>
      </div>

    {/* INVITES */}
    <div style={{ marginTop: 16, padding: 12, border: "1px solid #333", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>Inviter medlem</h2>

      <form onSubmit={createInvite} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
        <label style={{ display: "grid", gap: 6 }}>
          E-post
          <input
            type="email"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            required
            placeholder="navn@domene.no"
            style={{ padding: 10, minWidth: 260 }}
          />
        </label>

        <label style={{ display: "grid", gap: 6 }}>
          Rolle
          <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as FamilyRole)} style={{ padding: 10 }}>
            <option value="member">Medlem</option>
            <option value="parent">Foreldre</option>
            <option value="child">Barn</option>
            <option value="admin">Admin</option>
          </select>
        </label>

        <label style={{ display: "grid", gap: 6 }}>
          Kalender
          <select value={inviteCalendarOption} onChange={(e) => { setInviteCalendarOption(e.target.value); setInviteCalendarName(""); }} style={{ padding: 10, minWidth: 200 }}>
            <option value="none">Ingen kalender</option>
            <option value="new">Opprett ny kalender</option>
            {calendars.map((c) => (
              <option key={c.id} value={c.id}>{c.summary}</option>
            ))}
          </select>
        </label>

        {inviteCalendarOption === "new" && (
          <label style={{ display: "grid", gap: 6 }}>
            Kalendernavn
            <input
              value={inviteCalendarName}
              onChange={(e) => setInviteCalendarName(e.target.value)}
              placeholder="F.eks. Martine"
              style={{ padding: 10, minWidth: 160 }}
            />
          </label>
        )}

        <button type="submit" disabled={inviteBusy} style={{ padding: 10 }}>
          {inviteBusy ? "Oppretter…" : "Opprett invitasjon"}
        </button>
      </form>

      {lastInviteUrl && (
        <div style={{ marginTop: 10, padding: 10, border: "1px solid #3b6e52", borderRadius: 10, background: "rgba(82,179,117,0.05)" }}>
          <div style={{ fontSize: 12, color: "#86efac", marginBottom: 6, fontWeight: 600 }}>✓ Invitasjon sendt!</div>
          <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 6 }}>
            E-post er sendt. Du kan også dele denne lenken manuelt (SMS, WhatsApp e.l.) — den lar mottakeren opprette passord uten e-postlenken:
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <code style={{ padding: 8, border: "1px solid #222", borderRadius: 8, overflowX: "auto", fontSize: 11, flex: 1, minWidth: 0, wordBreak: "break-all" }}>
              {lastInviteUrl}
            </code>
            <button onClick={() => copy(lastInviteUrl)} style={{ padding: 8, flexShrink: 0 }}>
              Kopier
            </button>
          </div>
        </div>
      )}

      <h3 style={{ marginTop: 16 }}>Invitasjoner</h3>
      <div style={{ border: "1px solid #333", borderRadius: 8, overflow: "hidden" }}>
        {invites.map((inv) => {
          const statusColor =
            inv.status === "pending" ? "#52b375" :
            inv.status === "accepted" ? "#60a5fa" : "#6b7280";
          return (
            <div
              key={inv.id}
              onClick={() => setSelectedInviteId(inv.id)}
              style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderBottom: "1px solid #222", cursor: "pointer" }}
            >
              <span style={{ flex: 1, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{inv.email}</span>
              <span style={{ padding: "2px 10px", borderRadius: 999, background: statusColor, color: "#fff", fontSize: 12, flexShrink: 0 }}>{inv.status}</span>
              <span style={{ opacity: 0.4, fontSize: 16 }}>›</span>
            </div>
          );
        })}
        {!invites.length && (
          <div style={{ padding: "10px 14px", opacity: 0.7, fontSize: 14 }}>Ingen invitasjoner ennå.</div>
        )}
      </div>
    </div>

    {/* BARNEKONTO */}
    <div style={{ marginTop: 16, padding: 12, border: "1px solid #333", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>Barnekonto (uten e-post)</h2>
      <p style={{ marginTop: 0, opacity: 0.8, fontSize: 14 }}>
        Opprett en konto for barn som ikke har e-post. Barnet logger inn med brukernavn + passord.
      </p>

      <form onSubmit={createChild} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
        <label style={{ display: "grid", gap: 6 }}>
          Visningsnavn
          <input
            value={childName}
            onChange={(e) => setChildName(e.target.value)}
            required
            placeholder="F.eks. Ola"
            style={{ padding: 10, minWidth: 160 }}
          />
        </label>

        <label style={{ display: "grid", gap: 6 }}>
          Brukernavn (for innlogging)
          <input
            value={childUsername}
            onChange={(e) => setChildUsername(e.target.value.replace(/[^a-zA-Z0-9_-]/g, "").toLowerCase())}
            required
            placeholder="F.eks. ola"
            style={{ padding: 10, minWidth: 140 }}
          />
        </label>

        <label style={{ display: "grid", gap: 6 }}>
          Passord
          <input
            type="password"
            value={childPassword}
            onChange={(e) => setChildPassword(e.target.value)}
            required
            placeholder="Minst 6 tegn"
            style={{ padding: 10, minWidth: 140 }}
          />
        </label>

        <label style={{ display: "grid", gap: 6 }}>
          Kalender
          <select value={childCalendarOption} onChange={(e) => { setChildCalendarOption(e.target.value); setChildCalendarName(""); }} style={{ padding: 10, minWidth: 200 }}>
            <option value="none">Ingen kalender</option>
            <option value="new">Opprett ny kalender</option>
            {calendars.map((c) => (
              <option key={c.id} value={c.id}>{c.summary}</option>
            ))}
          </select>
        </label>

        {childCalendarOption === "new" && (
          <label style={{ display: "grid", gap: 6 }}>
            Kalendernavn (tomt = barnets navn)
            <input
              value={childCalendarName}
              onChange={(e) => setChildCalendarName(e.target.value)}
              placeholder={childName || "F.eks. Ola"}
              style={{ padding: 10, minWidth: 160 }}
            />
          </label>
        )}

        <button type="submit" disabled={createChildBusy} style={{ padding: 10 }}>
          {createChildBusy ? "Oppretter…" : "Opprett barnekonto"}
        </button>
      </form>

      {createChildError && (
        <div style={{ marginTop: 8, color: "#fca5a5", fontSize: 14 }}>{createChildError}</div>
      )}
      {createChildSuccess && (
        <div style={{ marginTop: 8, color: "#86efac", fontSize: 14 }}>{createChildSuccess}</div>
      )}
    </div>

        {/* MEMBERS */}
    <div style={{ marginTop: 16 }}>
      <h2>Medlemmer</h2>
      {isFreemium && members.length > 4 && (
        <div style={{ marginBottom: 12, padding: "10px 14px", border: "1px solid #92400e", borderRadius: 8, background: "#1c1008", fontSize: 13, color: "#fbbf24" }}>
          <strong>Obs:</strong> Du har {members.length} medlemmer, men gratis-planen tillater maks 4. Eksisterende medlemmer beholdes, men du kan ikke legge til flere.{" "}
          <a href="/billing" style={{ color: "#52b375", textDecoration: "none" }}>Oppgrader for å legge til flere →</a>
        </div>
      )}
      <div style={{ border: "1px solid #333", borderRadius: 8, overflow: "hidden" }}>
        {members.map((m) => (
          <div
            key={m.user_id}
            onClick={() => setSelectedMemberId(m.user_id)}
            style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderBottom: "1px solid #222", cursor: "pointer" }}
          >
            <span style={{ flex: 1, fontSize: 14 }}>{m.display_name ?? <span style={{ opacity: 0.5 }}>—</span>}</span>
            <span style={{ fontSize: 13, opacity: 0.6, flexShrink: 0, overflow: "hidden", textOverflow: "ellipsis", maxWidth: 160 }}>
              {m.username ? m.username : (m.email ?? "—")}
            </span>
            <span style={{ opacity: 0.4, fontSize: 16 }}>›</span>
          </div>
        ))}
        {!members.length && (
          <div style={{ padding: "10px 14px", opacity: 0.7, fontSize: 14 }}>Ingen medlemmer funnet.</div>
        )}
      </div>

      <button onClick={loadAll} style={{ marginTop: 12, padding: 10 }}>
        Oppdater alt
      </button>
    </div>

    {/* ── Tilbakemeldinger (kun superadmin) ── */}
    {feedbackAllowed && <div style={{ marginTop: 32, padding: 16, border: "1px solid #30363d", borderRadius: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16, flexWrap: "wrap", gap: 8 }}>
        <h2 style={{ margin: 0 }}>💬 Tilbakemeldinger ({feedbackItems.length})</h2>
        <button onClick={loadFeedback} disabled={feedbackLoading} style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #4b5563", background: "#1a1f2b", color: "#e6edf3", cursor: "pointer", fontSize: 13 }}>
          {feedbackLoading ? "Henter…" : "↻ Oppdater"}
        </button>
      </div>

      {feedbackLoading ? (
        <p style={{ opacity: 0.6, fontSize: 14 }}>Henter…</p>
      ) : feedbackItems.length === 0 ? (
        <p style={{ opacity: 0.6, fontSize: 14 }}>Ingen tilbakemeldinger ennå.</p>
      ) : (
        <div style={{ display: "grid", gap: 8 }}>
          {feedbackItems.map((f) => {
            const isExpanded = expandedFeedbackId === f.id;
            const typeLabel: Record<string, string> = { bug: "🐛 Feil", suggestion: "💡 Forslag", help: "❓ Hjelp", contact: "📬 Kontakt" };
            const typeColor: Record<string, string> = { bug: "#fca5a5", suggestion: "#86efac", help: "#93c5fd", contact: "#d4d4d8" };
            const dt = new Date(f.created_at).toLocaleString("nb-NO", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

            return (
              <div key={f.id} style={{ border: "1px solid #30363d", borderRadius: 10, overflow: "hidden" }}>
                {/* Rad */}
                <div
                  onClick={() => setExpandedFeedbackId(isExpanded ? null : f.id)}
                  style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", cursor: "pointer", background: isExpanded ? "#161b22" : "transparent", flexWrap: "wrap" }}
                >
                  <span style={{ fontSize: 12, fontWeight: 600, color: typeColor[f.type] ?? "#9ea89f", background: "rgba(255,255,255,0.06)", padding: "2px 8px", borderRadius: 999, flexShrink: 0 }}>
                    {typeLabel[f.type] ?? f.type}
                  </span>
                  <span style={{ flex: 1, fontSize: 14, fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {f.subject ?? f.message.slice(0, 60)}
                  </span>
                  <span style={{ fontSize: 12, opacity: 0.5, flexShrink: 0 }}>{dt}</span>
                  <span style={{ fontSize: 12, opacity: 0.4, flexShrink: 0 }}>{isExpanded ? "▲" : "▼"}</span>
                </div>

                {/* Utvidet innhold */}
                {isExpanded && (
                  <div style={{ padding: "12px 14px 14px", borderTop: "1px solid #21262d", background: "#0d1117" }}>
                    {f.subject && (
                      <div style={{ marginBottom: 8 }}>
                        <span style={{ fontSize: 11, opacity: 0.5, textTransform: "uppercase", letterSpacing: 1 }}>Emne</span>
                        <div style={{ fontSize: 14, marginTop: 2 }}>{f.subject}</div>
                      </div>
                    )}
                    <div style={{ marginBottom: 8 }}>
                      <span style={{ fontSize: 11, opacity: 0.5, textTransform: "uppercase", letterSpacing: 1 }}>Beskrivelse</span>
                      <div style={{ fontSize: 14, marginTop: 4, whiteSpace: "pre-wrap", lineHeight: 1.6, color: "#e6edf3" }}>{f.message}</div>
                    </div>
                    {f.email && (
                      <div style={{ marginBottom: 8 }}>
                        <span style={{ fontSize: 11, opacity: 0.5, textTransform: "uppercase", letterSpacing: 1 }}>E-post</span>
                        <div style={{ fontSize: 14, marginTop: 2 }}>
                          <a href={`mailto:${f.email}`} style={{ color: "#52b375", textDecoration: "none" }}>{f.email}</a>
                        </div>
                      </div>
                    )}
                    {f.page_url && (
                      <div style={{ marginBottom: 12 }}>
                        <span style={{ fontSize: 11, opacity: 0.5, textTransform: "uppercase", letterSpacing: 1 }}>Side</span>
                        <div style={{ fontSize: 12, marginTop: 2, opacity: 0.6, wordBreak: "break-all" }}>{f.page_url}</div>
                      </div>
                    )}
                    <button
                      onClick={() => deleteFeedback(f.id)}
                      style={{ padding: "5px 12px", borderRadius: 8, border: "1px solid #ef4444", background: "rgba(239,68,68,0.08)", color: "#fca5a5", cursor: "pointer", fontSize: 13 }}
                    >
                      Slett
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>}

    {/* ── Faresone ── */}
    <div style={{ marginTop: 32, padding: 16, border: "1px solid #7f1d1d", borderRadius: 12, background: "rgba(127,29,29,0.06)" }}>
      <h2 style={{ marginTop: 0, color: "#fca5a5", fontSize: 16 }}>⚠ Faresone</h2>
      <p style={{ color: "#9ea89f", fontSize: 14, margin: "0 0 16px" }}>
        Handlinger her er permanente og kan ikke angres.
      </p>
      <button
        onClick={() => { setShowDeleteFamily(true); setDeleteFamilyConfirm(""); setDeleteFamilyError(null); }}
        style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #ef4444", background: "rgba(239,68,68,0.1)", color: "#fca5a5", cursor: "pointer", fontSize: 14, fontWeight: 600 }}
      >
        Slett hele familien og all data
      </button>
    </div>

    {/* MODAL: Invite detaljer */}
    {(() => {
      if (!selectedInviteId) return null;
      const inv = invites.find((i) => i.id === selectedInviteId);
      if (!inv) return null;
      const acceptPath = `/accept-invite?token=${inv.token}`;
      const fullUrl = typeof window !== "undefined" ? new URL(acceptPath, window.location.origin).toString() : acceptPath;
      const isPending = inv.status === "pending";
      const isBusy = busyId === inv.id;
      return (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 150 }}
          onClick={(e) => { if (e.target === e.currentTarget) setSelectedInviteId(null); }}
        >
          <div style={{ background: "#0d1117", border: "1px solid #30363d", borderRadius: 14, padding: 20, maxWidth: 420, width: "90%" }}>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, color: "#e6edf3" }}>{inv.email}</div>
            <div style={{ display: "grid", gap: 12, fontSize: 14, color: "#e6edf3" }}>
              <div><span style={{ opacity: 0.6 }}>Rolle: </span>{inv.role}</div>
              <div><span style={{ opacity: 0.6 }}>Status: </span>{inv.status}</div>
              <div><span style={{ opacity: 0.6 }}>Utløper: </span>{fmtIso(inv.expires_at)}</div>
              {inv.accepted_at && <div><span style={{ opacity: 0.6 }}>Akseptert: </span>{fmtIso(inv.accepted_at)}</div>}
              <div>
                <button onClick={() => copy(fullUrl)} style={{ padding: "6px 12px" }}>Kopier invitasjonslenke</button>
              </div>
              {isPending && (
                <div>
                  <button
                    onClick={async () => { await cancelInvite(inv.id); setSelectedInviteId(null); }}
                    disabled={isBusy}
                    style={{ padding: "6px 12px" }}
                  >
                    {isBusy ? "Avbryter…" : "Avbryt invitasjon"}
                  </button>
                </div>
              )}
            </div>
            <div style={{ marginTop: 16 }}>
              <button onClick={() => setSelectedInviteId(null)} style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid #4b5563", background: "#1a1f2b", color: "#e6edf3", cursor: "pointer" }}>Lukk</button>
            </div>
          </div>
        </div>
      );
    })()}

    {/* MODAL: Kalender detaljer */}
    {(() => {
      if (!selectedCalId) return null;
      const c = calendars.find((x) => x.id === selectedCalId);
      if (!c) return null;
      const name = String((c as any).summary ?? (c as any).title ?? "");
      const displayList = calOrderDraft ?? calendars;
      const idx = displayList.findIndex((x) => x.id === selectedCalId);
      return (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 150 }}
          onClick={(e) => { if (e.target === e.currentTarget) setSelectedCalId(null); }}
        >
          <div style={{ background: "#0d1117", border: "1px solid #30363d", borderRadius: 14, padding: 20, maxWidth: 440, width: "90%", maxHeight: "85vh", overflowY: "auto" }}>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, color: "#e6edf3" }}>{name || "—"}</div>
            <div style={{ display: "grid", gap: 16, fontSize: 14, color: "#e6edf3" }}>
              {/* Prioritet */}
              <div>
                <div style={{ opacity: 0.6, marginBottom: 6 }}>Prioritet</div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <button
                    type="button"
                    disabled={idx <= 0}
                    style={{ padding: "6px 12px", opacity: idx <= 0 ? 0.4 : 1 }}
                    title="Flytt opp"
                    onClick={() => moveCalendarDraft(idx, "up")}
                  >↑</button>
                  <button
                    type="button"
                    disabled={idx >= displayList.length - 1}
                    style={{ padding: "6px 12px", opacity: idx >= displayList.length - 1 ? 0.4 : 1 }}
                    title="Flytt ned"
                    onClick={() => moveCalendarDraft(idx, "down")}
                  >↓</button>
                </div>
              </div>
              {/* Eier */}
              <div>
                <div style={{ opacity: 0.6, marginBottom: 6 }}>Eier</div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span>{c.owner_user_id ? (members.find((m) => m.user_id === c.owner_user_id)?.display_name ?? "—") : <span style={{ opacity: 0.5 }}>Ingen</span>}</span>
                  <button onClick={() => { setEditOwnerCalId(c.id); setEditOwnerUserId(c.owner_user_id ?? ""); }} style={{ padding: "4px 10px", fontSize: 12 }}>Endre</button>
                </div>
              </div>
              {/* ID */}
              <div>
                <div style={{ opacity: 0.6, marginBottom: 4 }}>ID</div>
                <div style={{ fontFamily: "monospace", fontSize: 12, wordBreak: "break-all", opacity: 0.8 }}>{c.id}</div>
              </div>
              {/* Opprettet */}
              <div><span style={{ opacity: 0.6 }}>Opprettet: </span>{fmtIso((c as any).created_at)}</div>
              {/* Handling */}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  onClick={() => { setSelectedCalId(null); startEditCalendar(c as any); }}
                  disabled={calBusy}
                  style={{ padding: "7px 14px" }}
                >
                  Endre navn
                </button>
                <button
                  onClick={async () => { setSelectedCalId(null); await deleteCalendar(c.id, name); }}
                  disabled={calBusy}
                  style={{ padding: "7px 14px", color: "#fca5a5" }}
                >
                  Slett
                </button>
              </div>
            </div>
            <div style={{ marginTop: 16 }}>
              <button onClick={() => setSelectedCalId(null)} style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid #4b5563", background: "#1a1f2b", color: "#e6edf3", cursor: "pointer" }}>Lukk</button>
            </div>
          </div>
        </div>
      );
    })()}

    {/* MODAL: Medlem detaljer */}
    {(() => {
      if (!selectedMemberId) return null;
      const m = members.find((x) => x.user_id === selectedMemberId);
      if (!m) return null;
      const isBusy = busyId === m.user_id;
      return (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 150 }}
          onClick={(e) => { if (e.target === e.currentTarget) setSelectedMemberId(null); }}
        >
          <div style={{ background: "#0d1117", border: "1px solid #30363d", borderRadius: 14, padding: 20, maxWidth: 440, width: "90%", maxHeight: "85vh", overflowY: "auto" }}>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, color: "#e6edf3" }}>{m.display_name ?? "—"}</div>
            <div style={{ display: "grid", gap: 16, fontSize: 14, color: "#e6edf3" }}>
              {/* E-post / Brukernavn */}
              <div>
                <div style={{ opacity: 0.6, marginBottom: 4 }}>E-post / Brukernavn</div>
                <div style={{ fontFamily: m.username ? "monospace" : "inherit" }}>{m.username ?? m.email ?? "—"}</div>
              </div>
              {/* Sist aktiv */}
              <div>
                <div style={{ opacity: 0.6, marginBottom: 4 }}>Sist aktiv</div>
                <div>{m.last_seen_at ? fmtIso(m.last_seen_at) : <span style={{ opacity: 0.4 }}>Ukjent</span>}</div>
              </div>
              {/* Rolle */}
              <div>
                <div style={{ opacity: 0.6, marginBottom: 6 }}>Rolle</div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <select
                    value={m.role}
                    disabled={isBusy}
                    onChange={(e) => setRole(m.user_id, e.target.value as FamilyRole)}
                    style={{ padding: 8, background: "#010409", color: "#e6edf3", border: "1px solid #30363d", borderRadius: 8 }}
                  >
                    <option value="admin">Admin</option>
                    <option value="parent">Foreldre</option>
                    <option value="child">Barn</option>
                    <option value="member">Medlem</option>
                  </select>
                  {isBusy && <span>…</span>}
                </div>
              </div>
              {/* Kalender */}
              <div>
                <div style={{ opacity: 0.6, marginBottom: 6 }}>Kalender</div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span>{m.calendar ? m.calendar.summary : <span style={{ opacity: 0.5 }}>Ingen</span>}</span>
                  <button onClick={() => { setEditMemberCalUserId(m.user_id); setEditMemberCalId(m.calendar?.id ?? ""); }} style={{ padding: "4px 10px", fontSize: 12 }}>Endre</button>
                </div>
              </div>
              {/* Vipps */}
              <div>
                <div style={{ opacity: 0.6, marginBottom: 6 }}>Vipps-nummer</div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span style={{ fontFamily: "monospace" }}>{m.vipps_number ?? <span style={{ opacity: 0.4, fontFamily: "inherit" }}>—</span>}</span>
                  <button onClick={() => { setEditVippsUserId(m.user_id); setEditVippsValue(m.vipps_number ?? ""); }} style={{ padding: "4px 10px", fontSize: 12 }}>Endre</button>
                </div>
              </div>
              {/* Kan foreslå (kun barn) */}
              {m.role === "child" && (
                <div>
                  <div style={{ opacity: 0.6, marginBottom: 6 }}>Kan foreslå gjøremål</div>
                  <button
                    onClick={() => toggleCanPropose(m.user_id, m.can_propose_chores ?? false)}
                    disabled={proposeBusyId === m.user_id}
                    title={m.can_propose_chores ? "Slå av" : "Slå på"}
                    style={{ width: 44, height: 24, borderRadius: 999, border: "none", background: m.can_propose_chores ? "#52b375" : "#4b5563", cursor: "pointer" }}
                  />
                </div>
              )}
              {/* Sett passord (kun barnekonto) */}
              {m.username && (
                <div>
                  <button onClick={() => { setResetPasswordId(m.user_id); setResetPasswordValue(""); }} style={{ padding: "6px 12px" }}>Sett passord</button>
                </div>
              )}
            </div>
            <div style={{ marginTop: 20, paddingTop: 16, borderTop: "1px solid #21262d", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <button onClick={() => setSelectedMemberId(null)} style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid #4b5563", background: "#1a1f2b", color: "#e6edf3", cursor: "pointer" }}>Lukk</button>
              <button
                onClick={() => { setDeleteMemberId(m.user_id); setDeleteMemberCalChoice("keep"); setSelectedMemberId(null); }}
                style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid #ef4444", background: "rgba(239,68,68,0.1)", color: "#fca5a5", cursor: "pointer", fontSize: 13 }}
              >
                Fjern fra familie
              </button>
            </div>
          </div>
        </div>
      );
    })()}

    {/* MODAL: Endre kalendernavn */}
    {editCalId && (
      <div
        style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}
        onClick={(e) => { if (e.target === e.currentTarget) { setEditCalId(null); setEditCalSummary(""); } }}
      >
        <div style={{ background: "#0d1117", border: "1px solid #30363d", borderRadius: 14, padding: 20, maxWidth: 380, width: "90%" }}>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, color: "#e6edf3" }}>Endre kalendernavn</div>
          <div style={{ display: "grid", gap: 12 }}>
            <input
              value={editCalSummary}
              onChange={(e) => setEditCalSummary(e.target.value)}
              placeholder="Kalendernavn"
              style={{ padding: "8px 10px", borderRadius: 8, background: "#010409", color: "#e6edf3", border: "1px solid #30363d", fontSize: 15, width: "100%", boxSizing: "border-box" as const }}
              autoFocus
            />
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={() => saveCalendarName(editCalId)}
                disabled={calBusy}
                style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid #52b375", background: "#52b375", color: "#fff", fontWeight: 600, cursor: "pointer" }}
              >
                {calBusy ? "Lagrer…" : "Lagre"}
              </button>
              <button
                onClick={() => { setEditCalId(null); setEditCalSummary(""); }}
                style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid #4b5563", background: "#1a1f2b", color: "#e6edf3", cursor: "pointer" }}
              >
                Avbryt
              </button>
            </div>
          </div>
        </div>
      </div>
    )}

    {/* MODAL: Endre eier på kalender */}
    {editOwnerCalId && (
      <div
        style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}
        onClick={(e) => { if (e.target === e.currentTarget) { setEditOwnerCalId(null); setEditOwnerUserId(""); } }}
      >
        <div style={{ background: "#0d1117", border: "1px solid #30363d", borderRadius: 14, padding: 20, maxWidth: 380, width: "90%" }}>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4, color: "#e6edf3" }}>Endre eier</div>
          <div style={{ fontSize: 13, opacity: 0.6, marginBottom: 16, color: "#e6edf3" }}>
            {calendars.find((c) => c.id === editOwnerCalId)?.summary ?? ""}
          </div>
          <div style={{ display: "grid", gap: 12 }}>
            <select
              value={editOwnerUserId}
              onChange={(e) => setEditOwnerUserId(e.target.value)}
              style={{ padding: "8px 10px", borderRadius: 8, background: "#010409", color: "#e6edf3", border: "1px solid #30363d", fontSize: 15, width: "100%", boxSizing: "border-box" as const }}
            >
              <option value="">Ingen</option>
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.display_name ?? m.email ?? m.user_id}
                </option>
              ))}
            </select>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={() => setCalendarOwner(editOwnerCalId, editOwnerUserId || null)}
                disabled={editOwnerBusy}
                style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid #52b375", background: "#52b375", color: "#fff", fontWeight: 600, cursor: "pointer" }}
              >
                {editOwnerBusy ? "Lagrer…" : "Lagre"}
              </button>
              <button
                onClick={() => { setEditOwnerCalId(null); setEditOwnerUserId(""); }}
                style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid #4b5563", background: "#1a1f2b", color: "#e6edf3", cursor: "pointer" }}
              >
                Avbryt
              </button>
            </div>
          </div>
        </div>
      </div>
    )}

    {/* MODAL: Endre kalender for bruker */}
    {editMemberCalUserId && (
      <div
        style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}
        onClick={(e) => { if (e.target === e.currentTarget) { setEditMemberCalUserId(null); setEditMemberCalId(""); } }}
      >
        <div style={{ background: "#0d1117", border: "1px solid #30363d", borderRadius: 14, padding: 20, maxWidth: 380, width: "90%" }}>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4, color: "#e6edf3" }}>Endre kalender</div>
          <div style={{ fontSize: 13, opacity: 0.6, marginBottom: 16, color: "#e6edf3" }}>
            {members.find((m) => m.user_id === editMemberCalUserId)?.display_name ?? ""}
          </div>
          <div style={{ display: "grid", gap: 12 }}>
            <select
              value={editMemberCalId}
              onChange={(e) => setEditMemberCalId(e.target.value)}
              style={{ padding: "8px 10px", borderRadius: 8, background: "#010409", color: "#e6edf3", border: "1px solid #30363d", fontSize: 15, width: "100%", boxSizing: "border-box" as const }}
            >
              <option value="">Ingen</option>
              {calendars.map((c) => (
                <option key={c.id} value={c.id}>{c.summary}</option>
              ))}
            </select>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={() => setMemberCalendar(editMemberCalUserId, editMemberCalId || null)}
                disabled={editMemberCalBusy}
                style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid #52b375", background: "#52b375", color: "#fff", fontWeight: 600, cursor: "pointer" }}
              >
                {editMemberCalBusy ? "Lagrer…" : "Lagre"}
              </button>
              <button
                onClick={() => { setEditMemberCalUserId(null); setEditMemberCalId(""); }}
                style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid #4b5563", background: "#1a1f2b", color: "#e6edf3", cursor: "pointer" }}
              >
                Avbryt
              </button>
            </div>
          </div>
        </div>
      </div>
    )}

    {/* MODAL: Nullstill passord */}
    {resetPasswordId && (
      <div
        style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}
        onClick={(e) => { if (e.target === e.currentTarget) { setResetPasswordId(null); setResetPasswordValue(""); } }}
      >
        <div style={{ background: "#0d1117", border: "1px solid #30363d", borderRadius: 14, padding: 20, maxWidth: 360, width: "90%" }}>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4, color: "#e6edf3" }}>Sett passord</div>
          <div style={{ fontSize: 13, opacity: 0.6, marginBottom: 16, color: "#e6edf3" }}>
            {members.find((m) => m.user_id === resetPasswordId)?.display_name ?? ""}
          </div>
          <div style={{ display: "grid", gap: 12 }}>
            <input
              type="password"
              value={resetPasswordValue}
              onChange={(e) => setResetPasswordValue(e.target.value)}
              placeholder="Nytt passord (minst 6 tegn)"
              style={{ padding: "8px 10px", borderRadius: 8, background: "#010409", color: "#e6edf3", border: "1px solid #30363d", fontSize: 15, width: "100%", boxSizing: "border-box" as const }}
              autoFocus
            />
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={() => resetChildPassword(resetPasswordId)}
                disabled={resetPasswordBusy || resetPasswordValue.length < 6}
                style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid #52b375", background: "#52b375", color: "#fff", fontWeight: 600, cursor: "pointer" }}
              >
                {resetPasswordBusy ? "Lagrer…" : "Lagre"}
              </button>
              <button
                onClick={() => { setResetPasswordId(null); setResetPasswordValue(""); }}
                style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid #4b5563", background: "#1a1f2b", color: "#e6edf3", cursor: "pointer" }}
              >
                Avbryt
              </button>
            </div>
          </div>
        </div>
      </div>
    )}

    {/* MODAL: Endre Vipps-nummer */}
    {editVippsUserId && (
      <div
        style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}
        onClick={(e) => { if (e.target === e.currentTarget) { setEditVippsUserId(null); setEditVippsValue(""); } }}
      >
        <div style={{ background: "#0d1117", border: "1px solid #30363d", borderRadius: 14, padding: 20, maxWidth: 340, width: "90%" }}>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4, color: "#e6edf3" }}>Endre Vipps-nummer</div>
          <div style={{ fontSize: 13, opacity: 0.6, marginBottom: 16, color: "#e6edf3" }}>
            {members.find((m) => m.user_id === editVippsUserId)?.display_name ?? ""}
          </div>
          <div style={{ display: "grid", gap: 12 }}>
            <input
              type="tel"
              value={editVippsValue}
              onChange={(e) => setEditVippsValue(e.target.value.replace(/\D/g, "").slice(0, 8))}
              placeholder="8-sifret Vipps-nummer"
              maxLength={8}
              style={{ padding: "8px 10px", borderRadius: 8, background: "#010409", color: "#e6edf3", border: "1px solid #30363d", fontSize: 15, width: "100%", boxSizing: "border-box" }}
              autoFocus
            />
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={() => saveVippsNumber(editVippsUserId)}
                disabled={editVippsBusy}
                style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid #52b375", background: "#52b375", color: "#fff", fontWeight: 600, cursor: "pointer" }}
              >
                {editVippsBusy ? "Lagrer…" : "Lagre"}
              </button>
              <button
                onClick={() => { setEditVippsUserId(null); setEditVippsValue(""); }}
                style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid #4b5563", background: "#1a1f2b", color: "#e6edf3", cursor: "pointer" }}
              >
                Avbryt
              </button>
            </div>
          </div>
        </div>
      </div>
    )}

    {/* MODAL: Fjern medlem fra familie */}
    {deleteMemberId && (() => {
      const m = members.find((x) => x.user_id === deleteMemberId);
      if (!m) return null;
      const name = m.display_name ?? m.username ?? m.email ?? "dette medlemmet";
      const hasCalendar = !!m.calendar;
      return (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.82)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}
          onClick={(e) => { if (e.target === e.currentTarget && !deleteMemberBusy) setDeleteMemberId(null); }}
        >
          <div style={{ background: "#0d1117", border: "1px solid #7f1d1d", borderRadius: 14, padding: 24, maxWidth: 420, width: "90%" }}>
            <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 8, color: "#fca5a5" }}>Fjern {name} fra familien?</div>
            <p style={{ color: "#9ea89f", fontSize: 14, margin: "0 0 20px", lineHeight: 1.6 }}>
              {m.username
                ? "Dette er en barnekonto. Kontoen og passordet vil bli permanent slettet."
                : "Brukeren mister tilgang til familien. De kan ikke logge inn på familiedata igjen."}
            </p>

            {hasCalendar && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 13, color: "#9ea89f", marginBottom: 10 }}>
                  {name} eier kalenderen <strong style={{ color: "#e6edf3" }}>{m.calendar!.summary}</strong>. Hva skal skje med den?
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer", padding: "10px 12px", borderRadius: 8, border: `1px solid ${deleteMemberCalChoice === "keep" ? "#52b375" : "#30363d"}`, background: deleteMemberCalChoice === "keep" ? "rgba(82,179,117,0.08)" : "transparent" }}>
                    <input type="radio" name="calChoice" value="keep" checked={deleteMemberCalChoice === "keep"} onChange={() => setDeleteMemberCalChoice("keep")} style={{ marginTop: 2 }} />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 14, color: "#e6edf3" }}>Behold kalenderen</div>
                      <div style={{ fontSize: 12, color: "#9ea89f" }}>Kalenderen forblir i familien uten eier, og hendelsene bevares.</div>
                    </div>
                  </label>
                  <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer", padding: "10px 12px", borderRadius: 8, border: `1px solid ${deleteMemberCalChoice === "delete" ? "#ef4444" : "#30363d"}`, background: deleteMemberCalChoice === "delete" ? "rgba(239,68,68,0.08)" : "transparent" }}>
                    <input type="radio" name="calChoice" value="delete" checked={deleteMemberCalChoice === "delete"} onChange={() => setDeleteMemberCalChoice("delete")} style={{ marginTop: 2 }} />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 14, color: "#fca5a5" }}>Slett kalender og hendelser</div>
                      <div style={{ fontSize: 12, color: "#9ea89f" }}>Alle hendelser i «{m.calendar!.summary}» slettes permanent.</div>
                    </div>
                  </label>
                </div>
              </div>
            )}

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button
                onClick={() => setDeleteMemberId(null)}
                disabled={deleteMemberBusy}
                style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #4b5563", background: "#1a1f2b", color: "#e6edf3", cursor: "pointer" }}
              >
                Avbryt
              </button>
              <button
                disabled={deleteMemberBusy}
                onClick={async () => {
                  setDeleteMemberBusy(true);
                  try {
                    const r = await fetch("/api/admin/members/delete", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ userId: deleteMemberId, deleteCalendar: deleteMemberCalChoice === "delete" }),
                    });
                    const j = await r.json().catch(() => ({}));
                    if (!r.ok) { setError(j?.error ?? "Feil ved sletting"); setDeleteMemberId(null); }
                    else {
                      setMembers((prev) => prev.filter((x) => x.user_id !== deleteMemberId));
                      await loadCalendars();
                      setDeleteMemberId(null);
                    }
                  } catch (e: any) { setError(e?.message ?? "Feil"); setDeleteMemberId(null); }
                  finally { setDeleteMemberBusy(false); }
                }}
                style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #ef4444", background: "#ef4444", color: "#fff", cursor: deleteMemberBusy ? "wait" : "pointer", fontWeight: 600 }}
              >
                {deleteMemberBusy ? "Fjerner…" : "Ja, fjern fra familie"}
              </button>
            </div>
          </div>
        </div>
      );
    })()}

    {/* MODAL: Slett familie */}
    {showDeleteFamily && (
      <div
        style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.9)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}
        onClick={(e) => { if (e.target === e.currentTarget && !deleteFamilyBusy) { setShowDeleteFamily(false); setDeleteFamilyConfirm(""); setDeleteFamilyError(null); } }}
      >
        <div style={{ background: "#0d1117", border: "1px solid #7f1d1d", borderRadius: 14, padding: 24, maxWidth: 440, width: "90%" }}>
          <div style={{ fontWeight: 700, fontSize: 18, marginBottom: 8, color: "#fca5a5" }}>Slett hele familien</div>
          <p style={{ color: "#9ea89f", fontSize: 14, margin: "0 0 8px", lineHeight: 1.6 }}>
            Dette vil <strong style={{ color: "#fca5a5" }}>permanent slette</strong> all familiedata:
          </p>
          <ul style={{ color: "#9ea89f", fontSize: 14, margin: "0 0 16px", paddingLeft: 20, lineHeight: 1.8 }}>
            <li>Alle kalendere og hendelser</li>
            <li>Alle {members.length} familiemedlemmer og roller</li>
            <li>Handleliste, middagsplaner, oppgaver</li>
            <li>Alle invitasjoner</li>
            <li>Barnekonto-brukere slettes permanent</li>
          </ul>
          <p style={{ color: "#9ea89f", fontSize: 13, margin: "0 0 16px", lineHeight: 1.6, padding: "10px 12px", background: "rgba(255,255,255,0.04)", borderRadius: 8, borderLeft: "3px solid #4b5563" }}>
            Din egen admin-konto beholdes slik at du kan logge inn igjen og opprette en ny familie.
            Vil du slette kontoen din også, gjør det via <strong style={{ color: "#e6edf3" }}>Min side → Faresone → Slett konto</strong> i forkant.
          </p>
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 13, color: "#9ea89f", marginBottom: 8 }}>
              Skriv inn familienavnet <strong style={{ color: "#e6edf3" }}>«{familyName}»</strong> for å bekrefte:
            </div>
            <input
              value={deleteFamilyConfirm}
              onChange={(e) => { setDeleteFamilyConfirm(e.target.value); setDeleteFamilyError(null); }}
              placeholder={familyName}
              disabled={deleteFamilyBusy}
              style={{ padding: "8px 12px", width: "100%", boxSizing: "border-box", borderRadius: 8, background: "#010409", color: "#e6edf3", border: "1px solid #7f1d1d", fontSize: 15 }}
              autoFocus
            />
            {deleteFamilyError && (
              <div style={{ marginTop: 8, color: "#fca5a5", fontSize: 13 }}>{deleteFamilyError}</div>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button
              onClick={() => { setShowDeleteFamily(false); setDeleteFamilyConfirm(""); setDeleteFamilyError(null); }}
              disabled={deleteFamilyBusy}
              style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #4b5563", background: "#1a1f2b", color: "#e6edf3", cursor: "pointer" }}
            >
              Avbryt
            </button>
            <button
              disabled={deleteFamilyBusy || deleteFamilyConfirm.toLowerCase() !== familyName.toLowerCase()}
              onClick={async () => {
                setDeleteFamilyBusy(true);
                setDeleteFamilyError(null);
                try {
                  const r = await fetch("/api/admin/family/delete", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ confirmName: deleteFamilyConfirm }),
                  });
                  const j = await r.json().catch(() => ({}));
                  if (!r.ok) { setDeleteFamilyError(j?.error ?? "Feil ved sletting"); }
                  else {
                    await supabaseBrowser.auth.signOut();
                    window.location.href = "/landing";
                  }
                } catch (e: any) { setDeleteFamilyError(e?.message ?? "Feil"); }
                finally { setDeleteFamilyBusy(false); }
              }}
              style={{
                padding: "8px 16px", borderRadius: 8, border: "1px solid #ef4444",
                background: deleteFamilyConfirm.toLowerCase() === familyName.toLowerCase() ? "#ef4444" : "rgba(239,68,68,0.2)",
                color: "#fff", cursor: (deleteFamilyBusy || deleteFamilyConfirm.toLowerCase() !== familyName.toLowerCase()) ? "not-allowed" : "pointer", fontWeight: 600,
                opacity: (deleteFamilyBusy || deleteFamilyConfirm.toLowerCase() !== familyName.toLowerCase()) ? 0.6 : 1,
              }}
            >
              {deleteFamilyBusy ? "Sletter…" : "Slett permanent"}
            </button>
          </div>
        </div>
      </div>
    )}
  </div>
);

}
