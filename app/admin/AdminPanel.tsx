// app/admin/AdminPanel.tsx
"use client";

import { useEffect, useState } from "react";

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
  const [busyId, setBusyId] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [calSummary, setCalSummary] = useState("");

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<FamilyRole>("member");
  const [lastInviteUrl, setLastInviteUrl] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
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

    useEffect(() => {
    setOrigin(window.location.origin);
    }, []);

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

  async function loadAll() {
    setError(null);
    try {
      await Promise.all([loadFamily(), loadMembers(), loadInvites(), loadCalendars()]);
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

    const acceptPath = j?.acceptUrl as string | undefined;
    if (acceptPath) {
      const abs = origin ? `${origin}${acceptPath}` : acceptPath;
        setLastInviteUrl(abs);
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
      <a
        href="/"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          padding: "8px 14px",
          borderRadius: 999,
          border: "1px solid #4b5563",
          background: "#1a1f2b",
          color: "#e6edf3",
          textDecoration: "none",
          fontSize: 14,
        }}
      >
        ← Tilbake til kalender
      </a>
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
        <div style={{ marginTop: 10, padding: 10, border: "1px solid #222", borderRadius: 10 }}>
          <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 6 }}>Invitasjonslenke</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <code style={{ padding: 8, border: "1px solid #222", borderRadius: 8, overflowX: "auto" }}>
              {lastInviteUrl}
            </code>
            <button onClick={() => copy(lastInviteUrl)} style={{ padding: 8 }}>
              Kopier
            </button>
          </div>
          <div style={{ marginTop: 6, fontSize: 12, opacity: 0.75 }}>
            (Hvis e-postinvitasjon er aktivert, trenger du vanligvis ikke denne lenken – den er mest for debugging.)
          </div>
        </div>
      )}

      <h3 style={{ marginTop: 16 }}>Invitasjoner</h3>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>E-post</th>
              <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>Rolle</th>
              <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>Status</th>
              <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>Utløper</th>
              <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>Lenke</th>
              <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>Handling</th>
            </tr>
          </thead>

          <tbody>
            {invites.map((inv) => {
              const acceptPath = `/accept-invite?token=${inv.token}`;
              const fullUrl =
                typeof window !== "undefined"
                  ? new URL(acceptPath, window.location.origin).toString()
                  : acceptPath;

              const isPending = inv.status === "pending";
              const isBusy = busyId === inv.id;

              return (
                <tr key={inv.id}>
                  <td style={{ padding: 8, borderBottom: "1px solid #222" }}>{inv.email}</td>
                  <td style={{ padding: 8, borderBottom: "1px solid #222" }}>{inv.role}</td>
                  <td style={{ padding: 8, borderBottom: "1px solid #222" }}>{inv.status}</td>
                  <td style={{ padding: 8, borderBottom: "1px solid #222" }}>{fmtIso(inv.expires_at)}</td>

                  <td style={{ padding: 8, borderBottom: "1px solid #222" }}>
                    <button onClick={() => copy(fullUrl)} style={{ padding: 8 }}>
                      Kopier lenke
                    </button>
                  </td>

                  <td style={{ padding: 8, borderBottom: "1px solid #222" }}>
                    {isPending ? (
                      <button
                        onClick={() => cancelInvite(inv.id)}
                        disabled={isBusy}
                        style={{ padding: 8 }}
                        title="Sletter invitasjonen (kun pending)"
                      >
                        {isBusy ? "Avbryter…" : "Avbryt"}
                      </button>
                    ) : (
                      <span style={{ opacity: 0.6, fontSize: 12 }}>—</span>
                    )}
                  </td>
                </tr>
              );
            })}

            {!invites.length && (
              <tr>
                <td colSpan={6} style={{ padding: 8, opacity: 0.8 }}>
                  Ingen invitasjoner ennå.
                </td>
              </tr>
            )}
          </tbody>
        </table>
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

    {/* CALENDARS */}
      <div style={{ marginTop: 16, padding: 12, border: "1px solid #333", borderRadius: 12 }}>
        <h2 style={{ marginTop: 0 }}>Kalendere</h2>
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

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>Navn</th>
                <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>Prioritet</th>
                <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>Eier</th>
                <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>ID</th>
                <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>Opprettet</th>
                <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>Handling</th>
              </tr>
            </thead>

            <tbody>
              {calendars.map((c) => {
                const name = String((c as any).summary ?? (c as any).title ?? "");

                return (
                  <tr key={c.id}>
                    {/* Navn */}
                    <td style={{ padding: 8, borderBottom: "1px solid #222" }}>
                      {name || <span style={{ opacity: 0.7 }}>—</span>}
                    </td>

                    {/* Prioritet */}
                    <td style={{ padding: 8, borderBottom: "1px solid #222", whiteSpace: "nowrap" }}>
                      <input
                        type="number"
                        value={(c as any).sort_order ?? 100}
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          setCalendars((prev) =>
                            prev.map((x) => (x.id === c.id ? ({ ...x, sort_order: n } as any) : x))
                          );
                        }}
                        style={{ width: 90, padding: 8 }}
                      />

                      <button
                        type="button"
                        disabled={calBusy}
                        style={{ padding: 8, marginLeft: 8 }}
                        title="Flytt opp"
                        onClick={async () => {
                          setCalBusy(true);
                          setError(null);
                          try {
                            // Sørg for unike/ryddige tall først (hindrer 2/3/2/3-krøll)
                            await normalizeCalendarOrders();

                            // reload skjer inni normalize, så bruk fersk liste:
                            const idx = calendars.findIndex(x => x.id === c.id);
                            if (idx <= 0) return;

                            const prev = calendars[idx - 1];
                            const currOrder = calendars[idx].sort_order ?? (idx + 1) * 10;
                            const prevOrder = prev.sort_order ?? idx * 10;

                            await updateCalendarOrder(c.id, prevOrder);
                            await updateCalendarOrder(prev.id, currOrder);

                            await loadCalendars();
                          } catch (e: any) {
                            setError(e?.message ?? "Kunne ikke flytte.");
                          } finally {
                            setCalBusy(false);
                          }
                        }}
                      >
                        ↑
                      </button>

                      <button
                        type="button"
                        disabled={calBusy}
                        style={{ padding: 8, marginLeft: 8 }}
                        title="Flytt ned"
                        onClick={async () => {
                          setCalBusy(true);
                          setError(null);
                          try {
                            await normalizeCalendarOrders();

                            const idx = calendars.findIndex(x => x.id === c.id);
                            if (idx < 0 || idx >= calendars.length - 1) return;

                            const next = calendars[idx + 1];
                            const currOrder = calendars[idx].sort_order ?? (idx + 1) * 10;
                            const nextOrder = next.sort_order ?? (idx + 2) * 10;

                            await updateCalendarOrder(c.id, nextOrder);
                            await updateCalendarOrder(next.id, currOrder);

                            await loadCalendars();
                          } catch (e: any) {
                            setError(e?.message ?? "Kunne ikke flytte.");
                          } finally {
                            setCalBusy(false);
                          }
                        }}
                      >
                        ↓
                      </button>

                    </td>

                    {/* Eier */}
                    <td style={{ padding: 8, borderBottom: "1px solid #222" }}>
                      <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                        <span style={{ fontSize: 13 }}>
                          {c.owner_user_id
                            ? (members.find((m) => m.user_id === c.owner_user_id)?.display_name ?? "—")
                            : <span style={{ opacity: 0.5 }}>Ingen</span>}
                        </span>
                        <button onClick={() => { setEditOwnerCalId(c.id); setEditOwnerUserId(c.owner_user_id ?? ""); }} style={{ padding: 4, fontSize: 12 }}>Endre</button>
                      </span>
                    </td>

                    {/* ID */}
                    <td style={{ padding: 8, borderBottom: "1px solid #222", fontFamily: "monospace" }}>
                      {c.id}
                    </td>

                    {/* Opprettet */}
                    <td style={{ padding: 8, borderBottom: "1px solid #222" }}>
                      {fmtIso((c as any).created_at)}
                    </td>

                    {/* Handling */}
                    <td style={{ padding: 8, borderBottom: "1px solid #222", display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        onClick={() => startEditCalendar(c as any)}
                        disabled={calBusy}
                        style={{ padding: 8 }}
                        type="button"
                      >
                        Endre navn
                      </button>
                      <button
                        onClick={() => deleteCalendar(c.id, name)}
                        disabled={calBusy}
                        style={{ padding: 8 }}
                        type="button"
                        title="Slett kalender"
                      >
                        Slett
                      </button>
                    </td>
                  </tr>
                );
              })}

              {!calendars.length && (
                <tr>
                  <td colSpan={6} style={{ padding: 8, opacity: 0.8 }}>
                    Ingen kalendere ennå.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

        {/* MEMBERS */}
    <div style={{ marginTop: 16 }}>
      <h2>Medlemmer</h2>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>Navn</th>
              <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>E-post / Brukernavn</th>
              <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>Rolle</th>
              <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>Kalender</th>
              <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>Vipps</th>
              <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>Kan foreslå</th>
              <th style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #333" }}>Handling</th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.user_id}>
                <td style={{ padding: 8, borderBottom: "1px solid #222" }}>
                  {m.display_name ?? <span style={{ opacity: 0.7 }}>—</span>}
                </td>
                <td style={{ padding: 8, borderBottom: "1px solid #222" }}>
                  {m.username
                    ? <span style={{ fontFamily: "monospace" }}>{m.username}</span>
                    : (m.email ?? <span style={{ opacity: 0.7 }}>—</span>)}
                </td>
                <td style={{ padding: 8, borderBottom: "1px solid #222" }}>
                  <select
                    value={m.role}
                    disabled={busyId === m.user_id}
                    onChange={(e) => setRole(m.user_id, e.target.value as FamilyRole)}
                    style={{ padding: 6 }}
                  >
                    <option value="admin">Admin</option>
                    <option value="parent">Foreldre</option>
                    <option value="child">Barn</option>
                    <option value="member">Medlem</option>
                  </select>
                  {busyId === m.user_id && <span style={{ marginLeft: 8 }}>…</span>}
                </td>
                {/* Kalender */}
                <td style={{ padding: 8, borderBottom: "1px solid #222" }}>
                  <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                    <span style={{ fontSize: 13 }}>
                      {m.calendar
                        ? m.calendar.summary
                        : <span style={{ opacity: 0.5 }}>Ingen</span>}
                    </span>
                    <button
                      onClick={() => { setEditMemberCalUserId(m.user_id); setEditMemberCalId(m.calendar?.id ?? ""); }}
                      style={{ padding: 4, fontSize: 12 }}
                    >
                      Endre
                    </button>
                  </span>
                </td>
                {/* Vipps */}
                <td style={{ padding: 8, borderBottom: "1px solid #222" }}>
                  <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                    <span style={{ fontSize: 13, fontFamily: "monospace" }}>
                      {m.vipps_number ?? <span style={{ opacity: 0.4, fontFamily: "inherit" }}>—</span>}
                    </span>
                    <button onClick={() => { setEditVippsUserId(m.user_id); setEditVippsValue(m.vipps_number ?? ""); }} style={{ padding: 4, fontSize: 12 }}>
                      Endre
                    </button>
                  </span>
                </td>
                {/* Kan foreslå gjøremål (kun barn) */}
                <td style={{ padding: 8, borderBottom: "1px solid #222" }}>
                  {m.role === "child" ? (
                    <button
                      onClick={() => toggleCanPropose(m.user_id, m.can_propose_chores ?? false)}
                      disabled={proposeBusyId === m.user_id}
                      title={m.can_propose_chores ? "Slå av mulighet til å foreslå" : "Slå på mulighet til å foreslå"}
                      style={{
                        width: 44, height: 24, borderRadius: 999, border: "none",
                        background: m.can_propose_chores ? "#52b375" : "#4b5563",
                        cursor: "pointer", flexShrink: 0,
                      }}
                    />
                  ) : (
                    <span style={{ opacity: 0.3, fontSize: 12 }}>—</span>
                  )}
                </td>
                <td style={{ padding: 8, borderBottom: "1px solid #222" }}>
                  {m.username && (
                    <button
                      onClick={() => { setResetPasswordId(m.user_id); setResetPasswordValue(""); }}
                      style={{ padding: 6 }}
                    >
                      Sett passord
                    </button>
                  )}
                </td>
              </tr>
            ))}

            {!members.length && (
              <tr>
                <td colSpan={6} style={{ padding: 8, opacity: 0.8 }}>
                  Ingen medlemmer funnet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <button onClick={loadAll} style={{ marginTop: 12, padding: 10 }}>
        Oppdater alt
      </button>
    </div>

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
  </div>
);

}
