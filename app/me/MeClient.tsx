// app/me/MeClient.tsx
"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
type Cal = {
    id: string;
    summary: string;
    sort_order: number | null;
    primary: boolean;
    backgroundColor?: string;
    };    

export default function MeClient() {
    const [cals, setCals] = useState<Cal[]>([]);
    const [email, setEmail] = useState<string>("");
    const [displayName, setDisplayName] = useState("");
    const [pw1, setPw1] = useState("");
    const [pw2, setPw2] = useState("");
    const [msg, setMsg] = useState<string | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [fullHeaderBgDraft, setFullHeaderBgDraft] = useState("#17211d");
    const [fullHeaderBg, setFullHeaderBg] = useState("#17211d");
    const [calColorDraft, setCalColorDraft] = useState<Record<string, string>>({});
    const [isAdmin, setIsAdmin] = useState(false);
    const miniSpinner: React.CSSProperties = {
        width: 12,
        height: 12,
        border: "2px solid rgba(255,255,255,0.25)",
        borderTopColor: "rgba(255,255,255,0.9)",
        borderRadius: 999,
        display: "inline-block",
        animation: "spin 0.8s linear infinite",
    };

  useEffect(() => {
  (async () => {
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
    if (u?.id) {
      await loadCalendars();

      const { data: prof } = await sb
        .from("profiles")
        .select("display_name")
        .eq("id", u.id)
        .maybeSingle();

      setDisplayName((prof?.display_name ?? "").toString());
    } else {
      setCals([]);
      setDisplayName("");
    }
  })();
}, []);

    function SavingBar({ busy }: { busy: boolean }) {
    if (!busy) return null;
    return (
        <div
        style={{
            margin: "12px 0",
            padding: 10,
            border: "1px solid #334155",
            borderRadius: 10,
            display: "inline-flex",
            gap: 10,
            alignItems: "center",
            opacity: 0.9,
        }}
        >
        <span style={miniSpinner} />
        <span>Lagrer…</span>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
    );
    }
  async function saveName() {
    setErr(null); setMsg(null);
    setBusy(true);
    const r = await fetch("/api/me/update-name", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName }),
    });
    const j = await r.json().catch(() => ({}));
    setBusy(false);

    if (!r.ok) return setErr(j?.error ?? "Kunne ikke lagre navn.");
    setMsg("Navn lagret.");
  }

    async function loadCalendars() {
    const r = await fetch("/api/calendars", { credentials: "include" });
    const j = await r.json().catch(() => []);
    setCals(Array.isArray(j) ? j : (j.calendars ?? []));
    setCalColorDraft((prev) => {
        const next: Record<string, string> = { ...prev };
        for (const c of (Array.isArray(j) ? j : (j.calendars ?? []))) {
            const v = (c.backgroundColor ?? "#9ea89f").toLowerCase();
            next[c.id] = v;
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

        if (opts?.reload !== false) {
            await loadCalendars();
        }
    }
    

    async function ensureUserHasUniqueSortOrders() {
    // Sjekk om vi har duplikater (inkl 0) eller nuller
    const orders = cals.map((c) => c.sort_order ?? 0);
    const hasNullOrZero = cals.some((c) => c.sort_order == null || c.sort_order === 0);
    const hasDuplicates = new Set(orders).size !== orders.length;

    if (!hasNullOrZero && !hasDuplicates) return; // alt ok

    // Sett en ren, unik rekkefølge for denne brukeren: 10,20,30...
    for (let i = 0; i < cals.length; i++) {
        const c = cals[i];
        await savePref(c.id, { sortOrder: (i + 1) * 10 }, { reload: false });
    }

    await loadCalendars();
    }

  async function savePassword() {
    setErr(null); setMsg(null);

    if (!pw1 || pw1.length < 8) return setErr("Passord må være minst 8 tegn.");
    if (pw1 !== pw2) return setErr("Passordene er ikke like.");

    setBusy(true);
    const r = await fetch("/api/auth/update-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: pw1 }),
    });
    const j = await r.json().catch(() => ({}));
    setBusy(false);

    if (!r.ok) return setErr(j?.error ?? "Kunne ikke oppdatere passord.");
    setMsg("Passord oppdatert.");
    setPw1(""); setPw2("");
  }

  return (
        <div style={{ minHeight: "100vh", padding: 16, display: "grid", placeItems: "start center" }}>
            <div style={{ width: "100%", maxWidth: 560, border: "1px solid #30363d", borderRadius: 12, padding: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
              <a href="/" style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 999, border: "1px solid #4b5563", background: "#1a1f2b", color: "#e6edf3", textDecoration: "none", fontSize: 14 }}>
                ← Tilbake til kalender
              </a>
              <a href="/ukepenger" style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 999, border: "1px solid #4b5563", background: "#1a1f2b", color: "#e6edf3", textDecoration: "none", fontSize: 14 }}>
                💰 Ukepenger
              </a>
              {isAdmin && (
                <a href="/admin" style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 999, border: "1px solid #4b5563", background: "#1a1f2b", color: "#e6edf3", textDecoration: "none", fontSize: 14 }}>
                  Admin
                </a>
              )}
            </div>
            <h1 style={{ marginTop: 0 }}>Min side</h1>
            <SavingBar busy={busy} />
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
                <h2 style={{ margin: "8px 0 0" }}>Profil</h2>
                <label style={{ display: "grid", gap: 6 }}>
                Navn
                <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} style={{ padding: 10 }} />
                </label>
                <button onClick={saveName} disabled={busy} style={{ padding: 10, display: "inline-flex", gap: 10, alignItems: "center", justifyContent: "center" }}>
                    {busy ? <span style={miniSpinner} /> : null}
                    {busy ? "Lagrer…" : "Lagre navn"}
                </button>

                <h2 style={{ margin: "16px 0 0" }}>Passord</h2>
                <label style={{ display: "grid", gap: 6 }}>
                Nytt passord
                <input type="password" value={pw1} onChange={(e) => setPw1(e.target.value)} style={{ padding: 10 }} />
                </label>
                <label style={{ display: "grid", gap: 6 }}>
                Gjenta passord
                <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} style={{ padding: 10 }} />
                </label>
                <button onClick={savePassword} disabled={busy} style={{ padding: 10, display: "inline-flex", gap: 10, alignItems: "center", justifyContent: "center" }}>
                    {busy ? <span style={miniSpinner} /> : null}
                    {busy ? "Oppdaterer…" : "Oppdater passord"}
                </button>

                {/* Kalenderinnstillinger */}
                <h2 style={{ margin: "16px 0 0" }}>Kalenderinnstillinger</h2>

                <div style={{ display: "grid", gap: 10 }}>
                {cals.length === 0 ? (
                    <p style={{ opacity: 0.8, margin: 0 }}>Ingen kalendere funnet.</p>
                ) : (
                    cals.map((c, idx) => (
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
                                background: (calColorDraft[c.id] ?? c.backgroundColor ?? "#9ea89f"),
                                display: "inline-block",
                            }}
                            />
                            <b>{c.summary}</b>
                            {c.primary ? <span style={{ opacity: 0.75 }}>(primær)</span> : null}
                        </div>

                        <div style={{ display: "flex", gap: 8 }}>
                            <button
                            type="button"
                            disabled={busy || idx === 0}
                            style={{ padding: 8, display: "inline-flex", gap: 8, alignItems: "center", justifyContent: "center" }}
                            onClick={async () => {
                                try {
                                    setErr(null);
                                    setBusy(true);

                                    await ensureUserHasUniqueSortOrders();

                                    const curr = cals[idx];
                                    const prev = cals[idx - 1];

                                    const currOrder = curr.sort_order ?? (idx + 1) * 10;
                                    const prevOrder = prev.sort_order ?? idx * 10;

                                    // SWAP: curr får prev sin order, prev får curr sin order
                                    await savePref(curr.id, { sortOrder: prevOrder }, { reload: false });
                                    await savePref(prev.id, { sortOrder: currOrder }, { reload: false });

                                    await loadCalendars();
                                } catch (e: any) {
                                    setErr(e.message);
                                } finally {
                                    setBusy(false);
                                }
                            }}
                            title="Flytt opp"
                            >
                            {busy ? <span style={miniSpinner} /> : "↑"}
                            </button>

                            <button
                            type="button"
                            disabled={busy || idx === cals.length - 1}
                            onClick={async () => {
                            try {
                                    setErr(null);
                                    setBusy(true);

                                    await ensureUserHasUniqueSortOrders();
                                    
                                    const curr = cals[idx];
                                    const next = cals[idx + 1];

                                    const currOrder = curr.sort_order ?? (idx + 1) * 10;
                                    const nextOrder = next.sort_order ?? (idx + 2) * 10;

                                    // SWAP: curr får next sin order, next får curr sin order
                                    await savePref(curr.id, { sortOrder: nextOrder }, { reload: false });
                                    await savePref(next.id, { sortOrder: currOrder }, { reload: false });

                                    await loadCalendars();
                                } catch (e: any) {
                                    setErr(e.message);
                                } finally {
                                    setBusy(false);
                                }
                            }}
                            style={{ padding: 8, display: "inline-flex", gap: 8, alignItems: "center", justifyContent: "center" }}
                            title="Flytt ned"
                            >
                            {busy ? <span style={miniSpinner} /> : "↓"}
                            </button>
                        </div>
                        </div>

                        <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        Farge:
                        <input
                            type="color"
                            value={(calColorDraft[c.id] ?? (c.backgroundColor ?? "#9ea89f")).toLowerCase()}
                            disabled={busy}
                            onChange={(e) => {
                                const v = e.target.value.toLowerCase();

                                // preview i UI
                                setCalColorDraft((m) => ({ ...m, [c.id]: v }));

                            }}
                            onMouseUp={async () => {
                                const v = (calColorDraft[c.id] ?? (c.backgroundColor ?? "#9ea89f")).toLowerCase();
                                if (v === (c.backgroundColor ?? "#9ea89f").toLowerCase()) return;

                                try {
                                setErr(null);
                                setBusy(true);
                                await savePref(c.id, { color: v }); // denne gjør reloadCalendars etterpå (ok)
                                } catch (er: any) {
                                setErr(er.message);
                                } finally {
                                setBusy(false);
                                }
                            }}
                            onBlur={async () => {
                                const v = (calColorDraft[c.id] ?? (c.backgroundColor ?? "#9ea89f")).toLowerCase();
                                if (v === (c.backgroundColor ?? "#9ea89f").toLowerCase()) return;

                                try {
                                setErr(null);
                                setBusy(true);
                                await savePref(c.id, { color: v });
                                } catch (er: any) {
                                setErr(er.message);
                                } finally {
                                setBusy(false);
                                }
                            }}
                        />
                        <span style={{ opacity: 0.8 }}>{c.backgroundColor ?? "#9ea89f"}</span>
                        </label>

                        <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                            try {
                            setErr(null);
                            setBusy(true);
                            await savePref(c.id, { sortOrder: null, color: null });
                            } catch (er: any) {
                            setErr(er.message);
                            } finally {
                            setBusy(false);
                            }
                        }}
                        style={{ padding: 8, display: "inline-flex", gap: 10, alignItems: "center", justifyContent: "center" }}
                        >
                        {busy ? <span style={miniSpinner} /> : null}
                        {busy ? "" : "Tilbakestill til standard"}
                        </button>
                    </div>
                    ))
                )}
                </div>
                <h2 style={{ margin: "16px 0 0" }}>Utseende</h2>

                <label style={{ display: "flex", alignItems: "center", gap: 10 }}>
                FULLKALENDER header-bakgrunn:
                <input
                    type="color"
                    value={fullHeaderBgDraft}
                    disabled={busy}
                    onChange={(e) => {
                    const v = e.target.value;
                    setFullHeaderBgDraft(v); // preview
                    setFullHeaderBg(v);      // oppdater UI direkte
                    }}
                    onMouseUp={async () => {
                    // commit når man slipper mus/touch
                    if (fullHeaderBgDraft === fullHeaderBg) return;
                    try {
                        setErr(null);
                        setBusy(true);

                        const r = await fetch("/api/me/ui-prefs", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        credentials: "include",
                        body: JSON.stringify({ fullcalendarHeaderBg: fullHeaderBgDraft }),
                        });
                        const j = await r.json().catch(() => ({}));
                        if (!r.ok) throw new Error(j?.error ?? "Kunne ikke lagre.");
                    } catch (er: any) {
                        setErr(er.message);
                    } finally {
                        setBusy(false);
                    }
                    }}
                    onBlur={async () => {
                    // fallback: commit når feltet mister fokus
                    try {
                        setErr(null);
                        setBusy(true);

                        const r = await fetch("/api/me/ui-prefs", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        credentials: "include",
                        body: JSON.stringify({ fullcalendarHeaderBg: fullHeaderBgDraft }),
                        });
                        const j = await r.json().catch(() => ({}));
                        if (!r.ok) throw new Error(j?.error ?? "Kunne ikke lagre.");
                    } catch (er: any) {
                        setErr(er.message);
                    } finally {
                        setBusy(false);
                    }
                    }}
                />
                <span style={{ opacity: 0.8 }}>{fullHeaderBgDraft}</span>
                </label>

            </div>
            </div>
        </div>
        );
}
