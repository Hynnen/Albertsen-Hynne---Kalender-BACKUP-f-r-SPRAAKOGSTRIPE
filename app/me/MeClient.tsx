// app/me/MeClient.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import PushSubscribe from "@/app/push-subscribe";

const STATUS_LABEL: Record<string, string> = {
  freemium: "Gratis",
  trialing: "Prøveperiode",
  active: "Aktiv",
  past_due: "Betaling forsinket",
  paused: "Pauset",
  cancelled: "Kansellert",
  expired: "Utløpt",
  gifted: "Gratis tilgang",
};

function SubscriptionBanner({ isAdmin }: { isAdmin: boolean }) {
  const [status, setStatus] = useState<string | null>(null);
  const [plan, setPlan] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/billing/status")
      .then((r) => r.ok ? r.json() : null)
      .then((j) => { if (j) { setStatus(j.status); setPlan(j.plan); } });
  }, []);

  if (!status) return null;

  const planLabel: Record<string, string> = { monthly: "Månedlig", biannual: "Halvårlig", annual: "Årlig" };
  const isFree = status === "freemium" || status === "expired" || status === "cancelled";
  const isWarn = status === "past_due" || status === "paused";
  const borderColor = isFree || isWarn ? (isWarn ? "#d97706" : "#30363d") : "#52b375";
  const statusColor = isFree ? "#8b949e" : isWarn ? "#d97706" : "#52b375";

  return (
    <div style={{
      border: `1px solid ${borderColor}`,
      borderRadius: 10,
      padding: "12px 14px",
      display: "flex",
      alignItems: "center",
      gap: 12,
      background: "#0d1117",
    }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 12, color: "#8b949e", marginBottom: 2 }}>Abonnement</div>
        <div style={{ fontSize: 14, fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ color: statusColor }}>{STATUS_LABEL[status] ?? status}</span>
          {plan && planLabel[plan] && (
            <span style={{ fontSize: 12, color: "#8b949e" }}>· {planLabel[plan]}</span>
          )}
        </div>
      </div>
      {isFree && isAdmin ? (
        <Link href="/billing" style={{
          background: "#52b375", color: "#fff",
          textDecoration: "none", fontSize: 13, fontWeight: 700,
          padding: "6px 14px", borderRadius: 7, whiteSpace: "nowrap",
        }}>
          Oppgrader
        </Link>
      ) : (
        <Link href="/billing" style={{
          color: "#8b949e", textDecoration: "none", fontSize: 13,
          padding: "6px 12px", border: "1px solid #30363d", borderRadius: 7, whiteSpace: "nowrap",
        }}>
          Administrer
        </Link>
      )}
    </div>
  );
}

type Cal = {
  id: string;
  summary: string;
  sort_order: number | null;
  primary: boolean;
  backgroundColor?: string;
};

const miniSpinner: React.CSSProperties = {
  width: 12,
  height: 12,
  border: "2px solid rgba(255,255,255,0.25)",
  borderTopColor: "rgba(255,255,255,0.9)",
  borderRadius: 999,
  display: "inline-block",
  animation: "spin 0.8s linear infinite",
};

function Spinner() {
  return (
    <>
      <span style={miniSpinner} />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </>
  );
}

function SkeletonBlock({ width = "100%", height = 16, radius = 6, style }: { width?: string | number; height?: number; radius?: number; style?: React.CSSProperties }) {
  return (
    <div style={{
      width,
      height,
      borderRadius: radius,
      background: "linear-gradient(90deg, #21262d 25%, #30363d 50%, #21262d 75%)",
      backgroundSize: "200% 100%",
      animation: "shimmer 1.4s ease-in-out infinite",
      ...style,
    }} />
  );
}

if (typeof document !== "undefined") {
  const s = document.createElement("style");
  s.textContent = `@keyframes shimmer { 0% { background-position: 200% 0 } 100% { background-position: -200% 0 } }`;
  document.head.appendChild(s);
}

type NotifPrefs = {
  feedback_received?: boolean;
  task_assigned?: boolean;
  payment_received?: boolean;
  task_completed?: boolean;
  task_needs_verification?: boolean;
  task_proposed?: boolean;
  proposal_reviewed?: boolean;
  pantry_expiry?: boolean;
  calendar_event?: boolean;
  child_calendar_event?: boolean;
};

function NotifToggle({
  label,
  prefKey,
  prefs,
  saving,
  onChange,
}: {
  label: string;
  prefKey: keyof NotifPrefs;
  prefs: NotifPrefs;
  saving: string | null;
  onChange: (key: keyof NotifPrefs, value: boolean) => void;
}) {
  const enabled = prefs[prefKey] !== false;
  const isSaving = saving === prefKey;
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", opacity: isSaving ? 0.6 : 1 }}>
      <input
        type="checkbox"
        checked={enabled}
        disabled={isSaving}
        onChange={(e) => onChange(prefKey, e.target.checked)}
        style={{ width: 16, height: 16, accentColor: "#52b375", cursor: "pointer" }}
      />
      <span style={{ fontSize: 14 }}>{label}</span>
    </label>
  );
}

type DefaultView = "person" | "full" | "month";
type DefaultPage = "calendar" | "ukepenger" | "shopping" | "dinner" | "recipes";

export default function MeClient() {
  const [cals, setCals] = useState<Cal[]>([]);
  const [email, setEmail] = useState<string>("");
  const [displayName, setDisplayName] = useState("");
  const [vippsNumber, setVippsNumber] = useState("");
  const [savingVipps, setSavingVipps] = useState(false);
  const [pw1, setPw1] = useState("");
  const [pw2, setPw2] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  // Per-operasjons busy-states
  const [savingName, setSavingName] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [savingHeaderBg, setSavingHeaderBg] = useState(false);
  const [colorBusyCalId, setColorBusyCalId] = useState<string | null>(null);
  const [moveBusyCalId, setMoveBusyCalId] = useState<string | null>(null);
  const [resetBusyCalId, setResetBusyCalId] = useState<string | null>(null);

  const [fullHeaderBgDraft, setFullHeaderBgDraft] = useState("#17211d");
  const [fullHeaderBg, setFullHeaderBg] = useState("#17211d");
  const [calColorDraft, setCalColorDraft] = useState<Record<string, string>>({});
  const [calOrderDraft, setCalOrderDraft] = useState<Cal[] | null>(null);
  const [savingCalOrder, setSavingCalOrder] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [notifPrefs, setNotifPrefs] = useState<NotifPrefs>({});
  const [notifRole, setNotifRole] = useState<string | null>(null);
  const [isSuperadmin, setIsSuperadmin] = useState(false);
  const [savingNotif, setSavingNotif] = useState<string | null>(null);

  const [initialLoading, setInitialLoading] = useState(true);

  const [defaultView, setDefaultView] = useState<DefaultView>("person");
  const [defaultFullCalFit, setDefaultFullCalFit] = useState(false);
  const [defaultFullCalTranspose, setDefaultFullCalTranspose] = useState(false);
  const [defaultPage, setDefaultPage] = useState<DefaultPage>("calendar");
  const [swipeNavEnabled, setSwipeNavEnabled] = useState(true);
  const [savingViewPrefs, setSavingViewPrefs] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Forlat familie
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveBusy, setLeaveBusy] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [leaveNeedsTransfer, setLeaveNeedsTransfer] = useState(false);
  const [familyMembers, setFamilyMembers] = useState<{ user_id: string; role: string; display_name: string | null }[]>([]);
  const [newAdminId, setNewAdminId] = useState("");

  async function loadAll() {
    setRefreshing(true);
    const sb = supabaseBrowser;
    const { data } = await sb.auth.getUser();
    const u = data.user;
    setEmail(u?.email ?? "");

    const adminRes = await fetch("/api/admin/family");
    setIsAdmin(adminRes.ok);

    const pr = await fetch("/api/me/ui-prefs", { credentials: "include" });
    const pj = await pr.json().catch(() => ({}));
    setFullHeaderBg(pj.fullcalendarHeaderBg ?? "#17211d");
    setFullHeaderBgDraft(pj.fullcalendarHeaderBg ?? "#17211d");
    const vp = pj.viewPrefs ?? {};
    setDefaultView(vp.defaultView ?? "person");
    setDefaultFullCalFit(vp.fullCalFit ?? false);
    setDefaultFullCalTranspose(vp.fullCalTranspose ?? false);
    setDefaultPage(vp.defaultPage ?? "calendar");
    const swipe = vp.swipeNavEnabled ?? true;
    setSwipeNavEnabled(swipe);
    localStorage.setItem("familio_swipe_nav", String(swipe));

    if (u?.id) {
      await loadCalendars();
      const { data: prof } = await sb
        .from("profiles")
        .select("display_name, vipps_number")
        .eq("id", u.id)
        .maybeSingle();
      setDisplayName((prof?.display_name ?? "").toString());
      setVippsNumber((prof?.vipps_number ?? "").toString());

      const nr = await fetch("/api/me/notification-prefs", { credentials: "include" });
      const nj = await nr.json().catch(() => ({}));
      setNotifPrefs(nj.prefs ?? {});
      setNotifRole(nj.role ?? null);
      setIsSuperadmin(nj.isSuperadmin ?? false);
    } else {
      setCals([]);
      setDisplayName("");
    }
    setRefreshing(false);
    setInitialLoading(false);
  }

  useEffect(() => { loadAll(); }, []);

  async function loadCalendars() {
    const r = await fetch("/api/calendars", { credentials: "include" });
    const j = await r.json().catch(() => []);
    const list: Cal[] = Array.isArray(j) ? j : (j.calendars ?? []);
    setCals(list);
    setCalColorDraft((prev) => {
      const next: Record<string, string> = { ...prev };
      for (const c of list) {
        next[c.id] = (c.backgroundColor ?? "#9ea89f").toLowerCase();
      }
      return next;
    });
  }

  async function savePref(
    calendarId: string,
    patch: { sortOrder?: number | null; color?: string | null },
    opts?: { reload?: boolean }
  ) {
    const r = await fetch("/api/me/calendar-prefs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ calendarId, ...patch }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j?.error ?? "Kunne ikke lagre.");
    if (opts?.reload !== false) await loadCalendars();
  }

  async function ensureUserHasUniqueSortOrders() {
    const orders = cals.map((c) => c.sort_order ?? 0);
    const hasNullOrZero = cals.some((c) => c.sort_order == null || c.sort_order === 0);
    const hasDuplicates = new Set(orders).size !== orders.length;
    if (!hasNullOrZero && !hasDuplicates) return;
    for (let i = 0; i < cals.length; i++) {
      await savePref(cals[i].id, { sortOrder: (i + 1) * 10 }, { reload: false });
    }
    await loadCalendars();
  }

  async function saveName() {
    setErr(null); setMsg(null);
    setSavingName(true);
    const r = await fetch("/api/me/update-name", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName }),
    });
    const j = await r.json().catch(() => ({}));
    setSavingName(false);
    if (!r.ok) return setErr(j?.error ?? "Kunne ikke lagre navn.");
    setMsg("Navn lagret.");
  }

  async function saveVipps() {
    setErr(null); setMsg(null);
    setSavingVipps(true);
    const r = await fetch("/api/me/update-vipps", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vippsNumber }),
    });
    const j = await r.json().catch(() => ({}));
    setSavingVipps(false);
    if (!r.ok) return setErr(j?.error ?? "Kunne ikke lagre Vipps-nummer.");
    setMsg("Vipps-nummer lagret.");
  }

  async function savePassword() {
    setErr(null); setMsg(null);
    if (!pw1 || pw1.length < 8) return setErr("Passord må være minst 8 tegn.");
    if (pw1 !== pw2) return setErr("Passordene er ikke like.");
    setSavingPassword(true);
    const r = await fetch("/api/auth/update-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: pw1 }),
    });
    const j = await r.json().catch(() => ({}));
    setSavingPassword(false);
    if (!r.ok) return setErr(j?.error ?? "Kunne ikke oppdatere passord.");
    setMsg("Passord oppdatert.");
    setPw1(""); setPw2("");
  }

  async function saveHeaderBg(value: string) {
    setSavingHeaderBg(true);
    try {
      const r = await fetch("/api/me/ui-prefs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ fullcalendarHeaderBg: value }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error ?? "Kunne ikke lagre.");
    } catch (er: any) {
      setErr(er.message);
    } finally {
      setSavingHeaderBg(false);
    }
  }

  async function saveViewPrefs() {
    setSavingViewPrefs(true);
    setErr(null);
    try {
      const r = await fetch("/api/me/ui-prefs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          viewPrefs: {
            defaultView,
            fullCalFit: defaultFullCalFit,
            fullCalTranspose: defaultFullCalTranspose,
            defaultPage,
            swipeNavEnabled,
          },
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error ?? "Kunne ikke lagre.");
      localStorage.setItem("familio_swipe_nav", String(swipeNavEnabled));
      setMsg("Standardvisning lagret.");
    } catch (er: any) {
      setErr(er.message);
    } finally {
      setSavingViewPrefs(false);
    }
  }

  async function saveColor(calId: string, color: string) {
    setColorBusyCalId(calId);
    try {
      await savePref(calId, { color });
    } catch (er: any) {
      setErr(er.message);
    } finally {
      setColorBusyCalId(null);
    }
  }

  function moveCalendar(idx: number, direction: "up" | "down") {
    const base = calOrderDraft ?? cals;
    const next = [...base];
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
    setCalOrderDraft(next);
  }

  async function saveCalOrder() {
    if (!calOrderDraft) return;
    setSavingCalOrder(true);
    setErr(null);
    try {
      for (let i = 0; i < calOrderDraft.length; i++) {
        await savePref(calOrderDraft[i].id, { sortOrder: (i + 1) * 10 }, { reload: false });
      }
      await loadCalendars();
      setCalOrderDraft(null);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setSavingCalOrder(false);
    }
  }

  async function saveNotifPref(key: keyof NotifPrefs, value: boolean) {
    setSavingNotif(key);
    const optimistic = { ...notifPrefs, [key]: value };
    setNotifPrefs(optimistic);
    try {
      await fetch("/api/me/notification-prefs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ [key]: value }),
      });
    } catch {
      setNotifPrefs(notifPrefs); // revert on error
    } finally {
      setSavingNotif(null);
    }
  }

  async function resetCalPref(calId: string) {
    setResetBusyCalId(calId);
    setErr(null);
    try {
      await savePref(calId, { sortOrder: null, color: null });
    } catch (er: any) {
      setErr(er.message);
    } finally {
      setResetBusyCalId(null);
    }
  }

  return (
    <div style={{ minHeight: "100vh", padding: 16, display: "grid", placeItems: "start center" }}>
      <div style={{ width: "100%", maxWidth: 560, border: "1px solid #30363d", borderRadius: 12, padding: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
          <button
            onClick={loadAll}
            disabled={refreshing}
            title="Oppdater"
            style={{ display: "inline-flex", alignItems: "center", padding: "7px 12px", borderRadius: 999, border: "1px solid #4b5563", background: "#1a1f2b", color: "#e6edf3", cursor: "pointer", fontSize: 16, opacity: refreshing ? 0.5 : 1 }}
          >
            {refreshing ? "…" : "↻"}
          </button>
          <button
            onClick={async () => { await supabaseBrowser.auth.signOut(); window.location.replace("/landing"); }}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 999, border: "1px solid #7f1d1d", background: "#1a1f2b", color: "#fca5a5", cursor: "pointer", fontSize: 14, marginLeft: "auto" }}
          >
            Logg ut
          </button>
        </div>

        <h1 style={{ marginTop: 0 }}>Min side</h1>

        <p style={{ opacity: 0.8, marginTop: 6 }}>
          Innlogget som: <b>{email || "—"}</b>
        </p>

        {err && (
          <div style={{ margin: "12px 0", padding: 12, border: "1px solid #ef4444", borderRadius: 10 }}>
            {err}
          </div>
        )}
        {msg && (
          <div style={{ margin: "12px 0", padding: 12, border: "1px solid #22c55e", borderRadius: 10 }}>
            {msg}
          </div>
        )}

        <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
          {/* Abonnement */}
          <SubscriptionBanner isAdmin={isAdmin} />

          {/* Profil */}
          <h2 style={{ margin: "8px 0 0" }}>Profil</h2>
          {initialLoading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <SkeletonBlock height={14} width="30%" />
              <SkeletonBlock height={40} radius={8} />
              <SkeletonBlock height={38} radius={8} />
              <SkeletonBlock height={14} width="40%" style={{ marginTop: 8 }} />
              <SkeletonBlock height={40} radius={8} />
              <SkeletonBlock height={38} radius={8} />
            </div>
          ) : (
            <>
              <label style={{ display: "grid", gap: 6 }}>
                Navn
                <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} style={{ padding: 10 }} />
              </label>
              <button
                onClick={saveName}
                disabled={savingName}
                style={{ padding: 10, display: "inline-flex", gap: 10, alignItems: "center", justifyContent: "center" }}
              >
                {savingName ? <><Spinner /> Lagrer…</> : "Lagre navn"}
              </button>

              <label style={{ display: "grid", gap: 6, marginTop: 8 }}>
                Vipps-nummer (8 sifre)
                <input
                  type="tel"
                  value={vippsNumber}
                  onChange={(e) => setVippsNumber(e.target.value.replace(/\D/g, "").slice(0, 8))}
                  placeholder="12345678"
                  maxLength={8}
                  style={{ padding: 10 }}
                />
              </label>
              <button
                onClick={saveVipps}
                disabled={savingVipps}
                style={{ padding: 10, display: "inline-flex", gap: 10, alignItems: "center", justifyContent: "center" }}
              >
                {savingVipps ? <><Spinner /> Lagrer…</> : "Lagre Vipps-nummer"}
              </button>
            </>
          )}

          {/* Passord */}
          <h2 style={{ margin: "16px 0 0" }}>Passord</h2>
          <label style={{ display: "grid", gap: 6 }}>
            Nytt passord
            <input type="password" value={pw1} onChange={(e) => setPw1(e.target.value)} style={{ padding: 10 }} />
          </label>
          <label style={{ display: "grid", gap: 6 }}>
            Gjenta passord
            <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} style={{ padding: 10 }} />
          </label>
          <button
            onClick={savePassword}
            disabled={savingPassword}
            style={{ padding: 10, display: "inline-flex", gap: 10, alignItems: "center", justifyContent: "center" }}
          >
            {savingPassword ? <><Spinner /> Oppdaterer…</> : "Oppdater passord"}
          </button>

          {/* Startside */}
          <h2 style={{ margin: "16px 0 0" }}>Startside</h2>
          <p style={{ fontSize: 13, color: "#8b949e", margin: "4px 0 0" }}>Hvilken side åpnes når du starter appen.</p>
          {initialLoading ? (
            <div style={{ display: "grid", gap: 10, marginTop: 4 }}>
              {[1,2,3,4,5].map((i) => <SkeletonBlock key={i} height={20} width={`${40+i*8}%`} />)}
            </div>
          ) : (
            <div style={{ display: "grid", gap: 10, marginTop: 8 }}>
              {([
                { value: "calendar", label: "📅 Kalender" },
                { value: "ukepenger", label: "💰 Ukepenger" },
                { value: "shopping", label: "🛒 Handleliste" },
                { value: "dinner", label: "🍽️ Middagsplan" },
                { value: "recipes", label: "💡 Middagstips" },
              ] as { value: DefaultPage; label: string }[]).map(({ value, label }) => (
                <label key={value} style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
                  <input
                    type="radio"
                    name="defaultPage"
                    checked={defaultPage === value}
                    onChange={() => setDefaultPage(value)}
                    style={{ accentColor: "#52b375", width: 16, height: 16, cursor: "pointer" }}
                  />
                  <span style={{ fontSize: 14 }}>{label}</span>
                </label>
              ))}
            </div>
          )}

          {/* Standardvisning (kalender) */}
          <h2 style={{ margin: "16px 0 0" }}>Standardvisning (kalender)</h2>
          {initialLoading ? (
            <div style={{ display: "grid", gap: 10, marginTop: 4 }}>
              <SkeletonBlock height={20} width="50%" />
              <SkeletonBlock height={20} width="55%" />
              <SkeletonBlock height={20} width="45%" />
              <SkeletonBlock height={36} radius={8} style={{ marginTop: 4 }} />
            </div>
          ) : (
            <div style={{ display: "grid", gap: 10, marginTop: 4 }}>
              {(["person", "full", "month"] as DefaultView[]).map((v) => (
                <label key={v} style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
                  <input
                    type="radio"
                    name="defaultView"
                    checked={defaultView === v}
                    onChange={() => setDefaultView(v)}
                    style={{ accentColor: "#52b375", width: 16, height: 16, cursor: "pointer" }}
                  />
                  <span style={{ fontSize: 14 }}>
                    {v === "person" ? "Personvisning" : v === "full" ? "Ukevisning" : "Månedvisning"}
                  </span>
                </label>
              ))}

              {defaultView === "full" && (
                <div style={{ marginLeft: 26, display: "grid", gap: 8, padding: "10px 12px", background: "#161b22", borderRadius: 8, border: "1px solid #30363d" }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={defaultFullCalFit}
                      onChange={(e) => setDefaultFullCalFit(e.target.checked)}
                      style={{ accentColor: "#52b375", width: 16, height: 16, cursor: "pointer" }}
                    />
                    <span style={{ fontSize: 14 }}>Tilpasset visning (kutt tekst, fyll skjermen)</span>
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={defaultFullCalTranspose}
                      onChange={(e) => setDefaultFullCalTranspose(e.target.checked)}
                      style={{ accentColor: "#52b375", width: 16, height: 16, cursor: "pointer" }}
                    />
                    <span style={{ fontSize: 14 }}>Snudd (kalendere nedover, dager bortover)</span>
                  </label>
                </div>
              )}

              <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", marginTop: 4 }}>
                <input
                  type="checkbox"
                  checked={swipeNavEnabled}
                  onChange={(e) => setSwipeNavEnabled(e.target.checked)}
                  style={{ accentColor: "#52b375", width: 16, height: 16, cursor: "pointer" }}
                />
                <span style={{ fontSize: 14 }}>Svipe for å bytte uke/måned (person- og månedvisning)</span>
              </label>

              <button
                onClick={saveViewPrefs}
                disabled={savingViewPrefs}
                style={{ padding: 10, display: "inline-flex", gap: 10, alignItems: "center", justifyContent: "center", marginTop: 4 }}
              >
                {savingViewPrefs ? <><Spinner /> Lagrer…</> : "Lagre startside og visning"}
              </button>
            </div>
          )}

          {/* Kalenderinnstillinger */}
          <h2 style={{ margin: "16px 0 0" }}>Kalenderinnstillinger</h2>

          {initialLoading ? (
            <div style={{ display: "grid", gap: 10, marginTop: 4 }}>
              {[1, 2, 3].map((i) => (
                <div key={i} style={{ padding: 10, border: "1px solid #30363d", borderRadius: 10, display: "grid", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <SkeletonBlock width={10} height={10} radius={999} />
                    <SkeletonBlock width="40%" height={14} />
                  </div>
                  <SkeletonBlock height={32} radius={8} />
                  <SkeletonBlock height={32} radius={8} />
                </div>
              ))}
            </div>
          ) : (<>

          {calOrderDraft && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "8px 0 0" }}>
              <button
                onClick={saveCalOrder}
                disabled={savingCalOrder}
                style={{ padding: "7px 16px", borderRadius: 999, border: "1px solid #52b375", background: "#52b375", color: "#fff", fontWeight: 600, cursor: "pointer", fontSize: 14, opacity: savingCalOrder ? 0.6 : 1 }}
              >
                {savingCalOrder ? <><Spinner /> Lagrer…</> : "Lagre rekkefølge"}
              </button>
              <button
                onClick={() => setCalOrderDraft(null)}
                disabled={savingCalOrder}
                style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid #4b5563", background: "transparent", color: "#9ea89f", cursor: "pointer", fontSize: 14 }}
              >
                Avbryt
              </button>
            </div>
          )}

          <div style={{ display: "grid", gap: 10, marginTop: calOrderDraft ? 8 : 0 }}>
            {cals.length === 0 ? (
              <p style={{ opacity: 0.8, margin: 0 }}>Ingen kalendere funnet.</p>
            ) : (
              (calOrderDraft ?? cals).map((c, idx) => {
                const displayList = calOrderDraft ?? cals;
                const isSavingColor = colorBusyCalId === c.id;
                const isResetting = resetBusyCalId === c.id;

                return (
                  <div
                    key={c.id}
                    style={{ display: "grid", gap: 8, padding: 10, border: "1px solid #30363d", borderRadius: 10 }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: 999,
                            background: calColorDraft[c.id] ?? c.backgroundColor ?? "#9ea89f",
                            display: "inline-block",
                          }}
                        />
                        <b>{c.summary}</b>
                        {c.primary ? <span style={{ opacity: 0.75 }}>(primær)</span> : null}
                      </div>

                      <div style={{ display: "flex", gap: 8 }}>
                        <button
                          type="button"
                          disabled={idx === 0}
                          style={{ padding: 8, display: "inline-flex", gap: 6, alignItems: "center", justifyContent: "center", minWidth: 36 }}
                          onClick={() => moveCalendar(idx, "up")}
                          title="Flytt opp"
                        >
                          ↑
                        </button>

                        <button
                          type="button"
                          disabled={idx === displayList.length - 1}
                          style={{ padding: 8, display: "inline-flex", gap: 6, alignItems: "center", justifyContent: "center", minWidth: 36 }}
                          onClick={() => moveCalendar(idx, "down")}
                          title="Flytt ned"
                        >
                          ↓
                        </button>
                      </div>
                    </div>

                    <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      Farge:
                      {isSavingColor && <Spinner />}
                      <input
                        type="color"
                        value={(calColorDraft[c.id] ?? c.backgroundColor ?? "#9ea89f").toLowerCase()}
                        disabled={isSavingColor}
                        onChange={(e) => {
                          const v = e.target.value.toLowerCase();
                          setCalColorDraft((m) => ({ ...m, [c.id]: v }));
                        }}
                        onMouseUp={async () => {
                          const v = (calColorDraft[c.id] ?? c.backgroundColor ?? "#9ea89f").toLowerCase();
                          if (v === (c.backgroundColor ?? "#9ea89f").toLowerCase()) return;
                          await saveColor(c.id, v);
                        }}
                        onBlur={async () => {
                          const v = (calColorDraft[c.id] ?? c.backgroundColor ?? "#9ea89f").toLowerCase();
                          if (v === (c.backgroundColor ?? "#9ea89f").toLowerCase()) return;
                          await saveColor(c.id, v);
                        }}
                      />
                      <span style={{ opacity: 0.8 }}>{calColorDraft[c.id] ?? c.backgroundColor ?? "#9ea89f"}</span>
                    </label>

                    <button
                      type="button"
                      disabled={isResetting}
                      onClick={() => resetCalPref(c.id)}
                      style={{ padding: 8, display: "inline-flex", gap: 8, alignItems: "center", justifyContent: "center" }}
                    >
                      {isResetting ? <><Spinner /> Tilbakestiller…</> : "Tilbakestill til standard"}
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* FULLKALENDER header-bakgrunn */}
          <label style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}>
            FULLKALENDER header-bakgrunn:
            {savingHeaderBg && <Spinner />}
            <input
              type="color"
              value={fullHeaderBgDraft}
              disabled={savingHeaderBg}
              onChange={(e) => {
                const v = e.target.value;
                setFullHeaderBgDraft(v);
                setFullHeaderBg(v);
              }}
              onMouseUp={async () => {
                if (fullHeaderBgDraft === fullHeaderBg) return;
                await saveHeaderBg(fullHeaderBgDraft);
              }}
              onBlur={async () => {
                await saveHeaderBg(fullHeaderBgDraft);
              }}
            />
            <span style={{ opacity: 0.8 }}>{fullHeaderBgDraft}</span>
          </label>

          </>)}

          {/* Varsler */}
          <h2 style={{ margin: "16px 0 0" }}>Varsler</h2>
          {initialLoading ? (
            <div style={{ display: "grid", gap: 10, marginTop: 4 }}>
              <SkeletonBlock height={38} radius={8} />
              <SkeletonBlock height={14} width="60%" />
              <SkeletonBlock height={20} width="80%" />
              <SkeletonBlock height={20} width="70%" />
              <SkeletonBlock height={20} width="75%" />
            </div>
          ) : (<>
          <PushSubscribe />

          {/* Varselpreferanser — vises kun for relevante roller */}
          {(isSuperadmin || notifRole === "child" || notifRole === "admin" || notifRole === "parent") && (
            <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
              <p style={{ margin: 0, fontSize: 13, opacity: 0.7 }}>Motta push-varsel for:</p>

              {isSuperadmin && (
                <NotifToggle
                  label="Ny tilbakemelding mottatt"
                  prefKey="feedback_received"
                  prefs={notifPrefs}
                  saving={savingNotif}
                  onChange={saveNotifPref}
                />
              )}

              {notifRole === "child" && (
                <>
                  <NotifToggle
                    label="Oppgave tildelt meg"
                    prefKey="task_assigned"
                    prefs={notifPrefs}
                    saving={savingNotif}
                    onChange={saveNotifPref}
                  />
                  <NotifToggle
                    label="Utbetaling mottatt"
                    prefKey="payment_received"
                    prefs={notifPrefs}
                    saving={savingNotif}
                    onChange={saveNotifPref}
                  />
                  <NotifToggle
                    label="Oppgaveforslag godkjent eller avslått"
                    prefKey="proposal_reviewed"
                    prefs={notifPrefs}
                    saving={savingNotif}
                    onChange={saveNotifPref}
                  />
                </>
              )}

              {(notifRole === "admin" || notifRole === "parent") && (
                <>
                  <NotifToggle
                    label="Barn har utført en oppgave (automatisk godkjent)"
                    prefKey="task_completed"
                    prefs={notifPrefs}
                    saving={savingNotif}
                    onChange={saveNotifPref}
                  />
                  <NotifToggle
                    label="Oppgave venter på din godkjenning"
                    prefKey="task_needs_verification"
                    prefs={notifPrefs}
                    saving={savingNotif}
                    onChange={saveNotifPref}
                  />
                  <NotifToggle
                    label="Barn har foreslått en oppgave"
                    prefKey="task_proposed"
                    prefs={notifPrefs}
                    saving={savingNotif}
                    onChange={saveNotifPref}
                  />
                  <NotifToggle
                    label="Noen la til eller endret noe i et barns kalender"
                    prefKey="child_calendar_event"
                    prefs={notifPrefs}
                    saving={savingNotif}
                    onChange={saveNotifPref}
                  />
                </>
              )}

              {/* pantry_expiry — alle roller */}
              <NotifToggle
                label="Varer nær utløpsdato (matlager)"
                prefKey="pantry_expiry"
                prefs={notifPrefs}
                saving={savingNotif}
                onChange={saveNotifPref}
              />
              {/* calendar_event — alle roller */}
              <NotifToggle
                label="Noen la til eller endret noe i min kalender"
                prefKey="calendar_event"
                prefs={notifPrefs}
                saving={savingNotif}
                onChange={saveNotifPref}
              />
            </div>
          )}
          </>)}


          {/* Faresone */}
          <h2 style={{ margin: "16px 0 0", color: "#fca5a5" }}>Faresone</h2>
          <div style={{ border: "1px solid #7f1d1d", borderRadius: 10, padding: "16px", background: "rgba(127,29,29,0.08)", display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <p style={{ margin: "0 0 8px", fontSize: 14, color: "#9ea89f", lineHeight: 1.6 }}>
                Forlat familien. Kontoen din beholdes, men du mister tilgang til familiens data.
                {" "}Er du siste medlem vil hele familien og alt innhold slettes.
              </p>
              <button
                onClick={async () => {
                  setLeaveOpen(true);
                  setLeaveError(null);
                  setLeaveNeedsTransfer(false);
                  setNewAdminId("");
                  if (isAdmin) {
                    const r = await fetch("/api/admin/members");
                    const j = await r.json().catch(() => ({}));
                    const others = (j.members ?? []).filter((m: { user_id: string }) => m.user_id !== (typeof window !== "undefined" ? undefined : ""));
                    setFamilyMembers(j.members ?? []);
                  }
                }}
                style={{ background: "none", border: "1px solid #7f1d1d", borderRadius: 8, padding: "8px 16px", fontSize: 14, color: "#fca5a5", cursor: "pointer" }}
              >
                Forlat familien
              </button>
            </div>
            <div style={{ borderTop: "1px solid #7f1d1d" }} />
            <div>
              <p style={{ margin: "0 0 8px", fontSize: 14, color: "#9ea89f", lineHeight: 1.6 }}>
                Sletter kontoen din permanent. Dersom du er eneste admin og det er andre familiemedlemmer, må du gi adminrollen videre først.
                Er du siste medlem vil hele familien og alt innhold slettes.
              </p>
              <button
                onClick={() => { setDeleteOpen(true); setDeleteConfirm(""); setDeleteError(null); }}
                style={{ background: "none", border: "1px solid #7f1d1d", borderRadius: 8, padding: "8px 16px", fontSize: 14, color: "#fca5a5", cursor: "pointer" }}
              >
                Slett konto
              </button>
            </div>
          </div>

        </div>
      </div>

      {/* ── Forlat familie-modal ── */}
      {leaveOpen && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 16 }}
          onClick={(e) => { if (e.target === e.currentTarget) setLeaveOpen(false); }}
        >
          <div style={{ background: "#161b22", border: "1px solid #7f1d1d", borderRadius: 14, padding: "28px 24px", width: "100%", maxWidth: 420, boxSizing: "border-box" }}>
            <h2 style={{ margin: "0 0 12px", fontSize: 20, fontWeight: 700, color: "#fca5a5" }}>Forlat familien</h2>

            {!leaveNeedsTransfer ? (
              <>
                <p style={{ margin: "0 0 16px", fontSize: 14, color: "#9ea89f", lineHeight: 1.6 }}>
                  Du meldes ut av familien. Kontoen din beholdes. Er du siste familiemedlem slettes alt familieinnhold permanent.
                </p>
                {leaveError && (
                  <div style={{ marginBottom: 12, padding: "8px 12px", borderRadius: 8, background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)", color: "#fca5a5", fontSize: 13 }}>
                    {leaveError}
                  </div>
                )}
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    disabled={leaveBusy}
                    onClick={async () => {
                      setLeaveBusy(true);
                      setLeaveError(null);
                      const res = await fetch("/api/me/leave-family", { method: "POST" });
                      const j = await res.json().catch(() => ({}));
                      if (!res.ok) {
                        if (j?.needsAdminTransfer) {
                          setLeaveNeedsTransfer(true);
                          const r = await fetch("/api/admin/members");
                          const mj = await r.json().catch(() => ({}));
                          setFamilyMembers(mj.members ?? []);
                        } else {
                          setLeaveError(j?.error ?? "Noe gikk galt. Prøv igjen.");
                        }
                        setLeaveBusy(false);
                        return;
                      }
                      window.location.replace("/onboarding");
                    }}
                    style={{ flex: 1, background: "#991b1b", color: "#fff", border: "none", borderRadius: 8, padding: "10px 16px", fontSize: 14, fontWeight: 600, cursor: leaveBusy ? "not-allowed" : "pointer", opacity: leaveBusy ? 0.7 : 1 }}
                  >
                    {leaveBusy ? "Melder ut…" : "Forlat familien"}
                  </button>
                  <button
                    onClick={() => setLeaveOpen(false)}
                    style={{ background: "none", border: "1px solid #30363d", borderRadius: 8, padding: "10px 16px", fontSize: 14, color: "#9ea89f", cursor: "pointer" }}
                  >
                    Avbryt
                  </button>
                </div>
              </>
            ) : (
              <>
                <p style={{ margin: "0 0 14px", fontSize: 14, color: "#9ea89f", lineHeight: 1.6 }}>
                  Du er eneste admin. Velg hvem som skal overta adminrollen før du forlater familien.
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 14 }}>
                  {familyMembers
                    .filter((m) => m.role !== "admin")
                    .map((m) => (
                      <label key={m.user_id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 8, border: `1px solid ${newAdminId === m.user_id ? "#52b375" : "#30363d"}`, background: newAdminId === m.user_id ? "rgba(82,179,117,0.08)" : "#0d1117", cursor: "pointer" }}>
                        <input type="radio" name="newAdmin" value={m.user_id} checked={newAdminId === m.user_id} onChange={() => setNewAdminId(m.user_id)} style={{ accentColor: "#52b375" }} />
                        <span style={{ fontSize: 14, color: "#e6edf3" }}>{m.display_name ?? m.user_id}</span>
                      </label>
                    ))}
                </div>
                {leaveError && (
                  <div style={{ marginBottom: 12, padding: "8px 12px", borderRadius: 8, background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)", color: "#fca5a5", fontSize: 13 }}>
                    {leaveError}
                  </div>
                )}
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    disabled={leaveBusy || !newAdminId}
                    onClick={async () => {
                      setLeaveBusy(true);
                      setLeaveError(null);
                      // Overfør adminrollen
                      const tr = await fetch("/api/admin/members/transfer-admin", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ newAdminUserId: newAdminId }),
                      });
                      if (!tr.ok) {
                        const j = await tr.json().catch(() => ({}));
                        setLeaveError(j?.error ?? "Klarte ikke å overføre adminrolle.");
                        setLeaveBusy(false);
                        return;
                      }
                      // Forlat familien
                      const lr = await fetch("/api/me/leave-family", { method: "POST" });
                      if (!lr.ok) {
                        const j = await lr.json().catch(() => ({}));
                        setLeaveError(j?.error ?? "Klarte ikke å forlate familien.");
                        setLeaveBusy(false);
                        return;
                      }
                      window.location.replace("/onboarding");
                    }}
                    style={{ flex: 1, background: newAdminId ? "#991b1b" : "#374151", color: "#fff", border: "none", borderRadius: 8, padding: "10px 16px", fontSize: 14, fontWeight: 600, cursor: leaveBusy || !newAdminId ? "not-allowed" : "pointer", opacity: leaveBusy ? 0.7 : 1 }}
                  >
                    {leaveBusy ? "Behandler…" : "Overfør og forlat"}
                  </button>
                  <button
                    onClick={() => { setLeaveOpen(false); setLeaveNeedsTransfer(false); }}
                    style={{ background: "none", border: "1px solid #30363d", borderRadius: 8, padding: "10px 16px", fontSize: 14, color: "#9ea89f", cursor: "pointer" }}
                  >
                    Avbryt
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Slett konto-modal ── */}
      {deleteOpen && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 16 }}
          onClick={(e) => { if (e.target === e.currentTarget) setDeleteOpen(false); }}
        >
          <div style={{ background: "#161b22", border: "1px solid #7f1d1d", borderRadius: 14, padding: "28px 24px", width: "100%", maxWidth: 420, boxSizing: "border-box" }}>
            <h2 style={{ margin: "0 0 12px", fontSize: 20, fontWeight: 700, color: "#fca5a5" }}>Slett konto</h2>
            <p style={{ margin: "0 0 16px", fontSize: 14, color: "#9ea89f", lineHeight: 1.6 }}>
              Dette kan ikke angres. All data knyttet til kontoen din slettes permanent.
              {isAdmin && " Er du siste admin med andre familiemedlemmer, vil du få en feilmelding — gi adminrollen videre først."}
            </p>
            <p style={{ margin: "0 0 8px", fontSize: 13, color: "#e6edf3" }}>
              Skriv <strong>SLETT</strong> for å bekrefte:
            </p>
            <input
              type="text"
              value={deleteConfirm}
              onChange={(e) => { setDeleteConfirm(e.target.value); setDeleteError(null); }}
              placeholder="SLETT"
              style={{ width: "100%", boxSizing: "border-box", padding: "9px 12px", borderRadius: 8, border: "1px solid #30363d", background: "#0d1117", color: "#e6edf3", fontSize: 14, marginBottom: 12 }}
            />
            {deleteError && (
              <div style={{ marginBottom: 12, padding: "8px 12px", borderRadius: 8, background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)", color: "#fca5a5", fontSize: 13 }}>
                {deleteError}
              </div>
            )}
            <div style={{ display: "flex", gap: 8 }}>
              <button
                disabled={deleteBusy || deleteConfirm !== "SLETT"}
                onClick={async () => {
                  setDeleteBusy(true);
                  setDeleteError(null);
                  const res = await fetch("/api/me/delete-account", { method: "POST" });
                  if (!res.ok) {
                    const j = await res.json().catch(() => ({}));
                    setDeleteError(j?.error ?? "Noe gikk galt. Prøv igjen.");
                    setDeleteBusy(false);
                    return;
                  }
                  await supabaseBrowser.auth.signOut();
                  window.location.replace("/landing");
                }}
                style={{ flex: 1, background: deleteConfirm === "SLETT" ? "#991b1b" : "#374151", color: "#fff", border: "none", borderRadius: 8, padding: "10px 16px", fontSize: 14, fontWeight: 600, cursor: deleteBusy || deleteConfirm !== "SLETT" ? "not-allowed" : "pointer", opacity: deleteBusy ? 0.7 : 1 }}
              >
                {deleteBusy ? "Sletter…" : "Slett konto permanent"}
              </button>
              <button
                onClick={() => setDeleteOpen(false)}
                style={{ background: "none", border: "1px solid #30363d", borderRadius: 8, padding: "10px 16px", fontSize: 14, color: "#9ea89f", cursor: "pointer" }}
              >
                Avbryt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
