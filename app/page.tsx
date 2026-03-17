// app/page.tsx
'use client'
import { supabaseBrowser } from "@/lib/supabase/client"; 
import React, {
  useEffect,
  useMemo,
  useState,
  useRef,
  CSSProperties,
} from 'react'

const modalBackdrop: CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.6)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
  animation: 'fadeIn 0.15s ease-out',
};

const modalBoxAnimated: CSSProperties = {
  background: '#0d1117',
  border: '1px solid #30363d',
  padding: 16,
  borderRadius: 12,
  width: '100%',
  maxWidth: 380,
  color: '#fff',
  animation: 'scaleIn 0.18s ease-out',

  // 👇 Viktig for landskap på mobil
  maxHeight: '90vh',
  overflowY: 'auto',
  boxSizing: 'border-box',
};


// Keyframes (inline via style injection)
if (typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.innerHTML = `
    @keyframes spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes scaleIn {
      from { opacity: 0; transform: scale(0.92); }
      to { opacity: 1; transform: scale(1); }
    }
    @keyframes pulse {
      0%, 100% { opacity: 0.35; }
      50% { opacity: 0.7; }
    }
  `;
  document.head.appendChild(style);
}

const IconLeft = (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none"
    viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor"
    style={{ width: 22, height: 22 }}>
    <path strokeLinecap="round" strokeLinejoin="round"
      d="M15.75 19.5L8.25 12l7.5-7.5" />
  </svg>
)

const IconRight = (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none"
    viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor"
    style={{ width: 22, height: 22 }}>
    <path strokeLinecap="round" strokeLinejoin="round"
      d="M8.25 4.5l7.5 7.5-7.5 7.5" />
  </svg>
)

const IconPlus = (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none"
    viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor"
    style={{ width: 22, height: 22 }}>
    <path strokeLinecap="round" strokeLinejoin="round"
      d="M12 4.5v15m7.5-7.5h-15" />
  </svg>
)

const IconCalendarWeek = (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none"
    viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor"
    style={{ width: 22, height: 22 }}>
    <path strokeLinecap="round" strokeLinejoin="round"
      d="M8 2v4m8-4v4M3 9h18M5 9v10a2 2 0 002 2h10a2 2 0 002-2V9" />
    <path strokeLinecap="round" strokeLinejoin="round"
      d="M7 13h10v4H7z" />
  </svg>
)

const IconCalendarFull = (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none"
    viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor"
    style={{ width: 22, height: 22 }}>
    <path strokeLinecap="round" strokeLinejoin="round"
      d="M8 2v4m8-4v4M3 9h18M5 9v10a2 2 0 002 2h10a2 2 0 002-2V9" />
  </svg>
)

const IconCalendarMonth = (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none"
    viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor"
    style={{ width: 22, height: 22 }}>
    <path strokeLinecap="round" strokeLinejoin="round"
      d="M8 2v4m8-4v4M3 9h18M5 9v10a2 2 0 002 2h10a2 2 0 002-2V9" />
    <path strokeLinecap="round" strokeLinejoin="round"
      d="M7 13h2v2H7zm4 0h2v2h-2zm4 0h2v2h-2zM7 17h2v2H7zm4 0h2v2h-2z" />
  </svg>
)

const IconBubble = (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="currentColor"
    viewBox="0 0 24 24"
    style={{ width: 20, height: 20 }}
  >
    <circle cx="12" cy="12" r="7" />
  </svg>
)

const IconStripe = (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="currentColor"
    viewBox="0 0 24 24"
    style={{ width: 20, height: 20 }}
  >
    <rect x="5" y="7" width="14" height="10" rx="2" />
  </svg>
)

// Sliders-ikon for "Mer"-dropdown
const IconSliders = (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor" style={{ width: 22, height: 22 }}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6h9.75M10.5 6a1.5 1.5 0 1 1-3 0m3 0a1.5 1.5 0 1 0-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-9.75 0h9.75" />
  </svg>
)

type Cal = { id: string; summary: string; sort_order?: number | null; primary?: boolean; backgroundColor?: string; is_mine?: boolean; locked?: boolean }
type GEvent = any
type SelectedEvent = { event: GEvent; calendarId: string } | null
const HOURS = Array.from({ length: 24 }, (_, i) =>
  String(i).padStart(2, '0')
)

const MINUTES = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55']


// -------- HJELPEFUNKSJONER --------
function parseDateOnly(dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function UserMiniBar() {
  const [label, setLabel] = useState<string>("");

  useEffect(() => {
    let mounted = true;

    async function load() {
      const { data } = await supabaseBrowser.auth.getUser();
      const u = data.user;
      if (!mounted) return;
      if (!u) { setLabel(""); return; }
      const profRes = await supabaseBrowser.from("profiles").select("display_name").eq("id", u.id).maybeSingle();
      if (!mounted) return;
      const name = ((profRes.data as any)?.display_name ?? "").toString().trim();
      setLabel(name ? `${name} — ${u.email}` : (u.email ?? ""));
    }

    load();
    const { data: sub } = supabaseBrowser.auth.onAuthStateChange(() => { load(); });
    return () => { mounted = false; sub.subscription.unsubscribe(); };
  }, []);

  if (!label) return null;
  return (
    <div style={{ marginTop: 8, fontSize: 13, opacity: 0.5, textAlign: "center" }}>
      {label}
    </div>
  );
}

function normalizeToMinuteOptions(t: string, fallback: string = "00:00") {
  if (!t) return fallback
  const [hRaw, mRaw] = t.split(":")
  const h = HOURS.includes(hRaw) ? hRaw : fallback.split(":")[0]
  const m = MINUTES.includes(mRaw) ? mRaw : fallback.split(":")[1] // <- hvis "59" => "00"
  return `${h}:${m}`
}


// 🆕 Felles helper: regn ut [start, end) for et event
function getEventRange(e: any): { start: Date; end: Date } | null {
  if (!e.start || !e.end) return null

  let start: Date
  let end: Date

  // All-day event
  if (e.start.date && e.end.date) {
    start = parseDateOnly(e.start.date)
    end = parseDateOnly(e.end.date)

    if (e.start.date === e.end.date) {
      // Google / gamle events med samme dato: tolk som én dag
      end = new Date(end.getTime() + 24 * 60 * 60 * 1000)
    } else {
      // Google-standard: end = dagen etter siste dag → bruk som [start, end)
      // (ingen -1 lenger)
    }
  }
  // Event med klokkeslett
  else if (e.start.dateTime && e.end.dateTime) {
    start = new Date(e.start.dateTime)
    end = new Date(e.end.dateTime)
  } else {
    return null
  }

  return { start, end }
}

function startOfWeek(d: Date) {
  const n = new Date(d)
  const dow = (n.getDay() + 6) % 7 // mandag = 0
  n.setHours(0, 0, 0, 0)
  n.setDate(n.getDate() - dow)
  return n
}

function isoLocal(d: Date) {
  const tzOffset = d.getTimezoneOffset()
  const sign = tzOffset <= 0 ? '+' : '-'
  const abs = Math.abs(tzOffset)
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0') +
    'T' +
    String(d.getHours()).padStart(2, '0') +
    ':' +
    String(d.getMinutes()).padStart(2, '0') +
    ':' +
    String(d.getSeconds()).padStart(2, '0') +
    sign +
    String(Math.floor(abs / 60)).padStart(2, '0') +
    ':' +
    String(abs % 60).padStart(2, '0')
  )
}

function goToWeek(year: number, week: number) {
  const simple = new Date(year, 0, 1 + (week - 1) * 7)
  const dow = simple.getDay()
  const ISOweekStart = simple
  if (dow <= 4) {
    ISOweekStart.setDate(simple.getDate() - simple.getDay() + 1)
  } else {
    ISOweekStart.setDate(simple.getDate() + 8 - simple.getDay())
  }
  return ISOweekStart
}

function getWeekNumber(date: Date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const dayNum = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  return Math.ceil((((d as any) - (yearStart as any)) / 86400000 + 1) / 7)
}

function fmtTime(d: Date) {
  return d.toLocaleTimeString('no-NO', { hour: '2-digit', minute: '2-digit' })
}

function fmtTimeRange(e: any) {
  const sRaw = e?.start?.dateTime
  const eRaw = e?.end?.dateTime
  if (!sRaw || !eRaw) return ''

  const start = new Date(sRaw)
  const end = new Date(eRaw)

  // RUND OPP slutt til nærmeste minutt (fikser 19:59 når det egentlig er 20:00)
  const endMs = end.getTime()
  const endRounded = new Date(Math.ceil(endMs / 60000) * 60000)

  const s = fmtTime(start)
  const en = fmtTime(endRounded)
  return `${s}–${en}`
}


function toDateInput(d: Date) {
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// -------- STYLING-OBJEKTER --------
const btnIcon: CSSProperties = {
  width: 44,
  height: 44,
  borderRadius: 999,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: '#1a1f2b',
  border: '1px solid #4b5563',
  color: '#fff',
  cursor: 'pointer',
  padding: 0,
};

const btnSmall: CSSProperties = {
  //marginLeft: 8,
  padding: '6px 10px',
  borderRadius: 999,
  border: '1px solid #4b5563',
  background: '#1a1f2b',
  color: '#ffffff',
  cursor: 'pointer',
}

const btnDelete: CSSProperties = {
  //background: '#7f1d1d',
  padding: '6px 10px',
  borderRadius: 999,
  border: '1px solid #b91c1c',
  color: '#fee2e2',
  cursor: 'pointer',
}

const inputStyle: CSSProperties = {
  width: '100%',
  background: '#0d1117',
  color: '#fff',
  border: '1px solid #30363d',
  padding: 6,
  borderRadius: 6,
  fontSize: 16,
}

const spinner: CSSProperties = {
  width: 22,
  height: 22,
  borderRadius: 999,
  border: '3px solid #30363d',
  borderTopColor: '#e6edf3',
  animation: 'spin 0.8s linear infinite',
}


// -------- KOMPONENT --------

export default function Page() {
  const activeWeekKeyRef = useRef<string>("")
  const touchStartXRef = useRef<number | null>(null)
  const touchStartYRef = useRef<number | null>(null)
  const [swipeNavEnabled, setSwipeNavEnabled] = useState(true)
  const [eventsLoading, setEventsLoading] = useState(false)
  // cache per uke + kalender-sett
  const weekCacheRef = useRef(
    new Map<string, { ts: number; data: Record<string, GEvent[]> }>()
  )
  const inflightRef = useRef(new Map<string, Promise<Record<string, GEvent[]>>>())
  // Monotonic serial per cache-key: bumped by invalidateWeek so stale prefetch
  // promises skip their cache write if a newer forced fetch has since run.
  const cacheWriteSerialRef = useRef(new Map<string, number>())

  function weekKey(s: Date, e: Date, calendarIds: string[]) {
    return `${s.toISOString()}|${e.toISOString()}|${calendarIds.slice().sort().join(",")}`
  }
  const wasModalOpenRef = useRef(false)

  const WEEK_CACHE_TTL_MS = 60_000 // 1 min (juster som du vil)
  const [authed, setAuthed] = useState<boolean | null>(null)
  const [cals, setCals] = useState<Cal[]>([])
  const [eventsByCal, setEventsByCal] = useState<Record<string, GEvent[]>>({})
  const [now, setNow] = useState(new Date())
  const [modalOpen, setModalOpen] = useState(false)
  const [selected, setSelected] = useState<SelectedEvent>(null)
  const [modalBusy, setModalBusy] = useState(false)
  const [bubbleMode, setBubbleMode] = useState(true); // true = bobler, false = stripe
  const [editScope, setEditScope] = useState<'single' | 'series' | 'future'>('single')
    // Filter / valgt person
  const [personFilter, setPersonFilter] = useState<string | null>(null)
  const [fullHeaderBg, setFullHeaderBg] = useState("#17211d");


 const [form, setForm] = useState({
  summary: '',
  date: '',
  endDate: '',
  start: '17:00',
  end: '18:00',
  allDay: true,
  location: '',
  description: '',
  repeat: '' as '' | 'weekly' | 'biweekly' | 'monthly',
  repeatUntil: '',
})


  // hvilke kalendere er valgt for NY aktivitet
  const [selectedCalIds, setSelectedCalIds] = useState<string[]>([])

  const weekNumber = useMemo(() => getWeekNumber(now), [now])
  const [showWeekPicker, setShowWeekPicker] = useState(false)
  const [weekInput, setWeekInput] = useState('')
  const [weekDateInput, setWeekDateInput] = useState('')
  const [fullView, setFullView] = useState(false)
  const [monthView, setMonthView] = useState(false)
  const [fullCalFit, setFullCalFit] = useState(false)
  const [fullCalTranspose, setFullCalTranspose] = useState(false)
  const [expandedDayKeys, setExpandedDayKeys] = useState<Set<string>>(new Set())
  const [viewMenuOpen, setViewMenuOpen] = useState(false)
  const initialRepeatRef = useRef<string>('');
  const initialRepeatUntilRef = useRef<string>('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const todayKey = new Date().toISOString().slice(0, 10);
  const [familyName, setFamilyName] = useState<string>("");
  useEffect(() => {
    if (!modalOpen) return;

    // Auto-åpne hvis det finnes "avanserte" verdier (typisk ved redigering)
    const hasAdvanced =
      !!(form.description?.trim()) ||
      !!(form.location?.trim()) ||
      !!(form.repeat) ||
      !!(form.repeatUntil);

    if (hasAdvanced) setShowAdvanced(true);
  }, [modalOpen]); 

  useEffect(() => {
    (async () => {
      const r = await fetch("/api/family");
      const j = await r.json().catch(() => ({}));
      if (r.ok) setFamilyName(j?.family?.name ?? "");
    })();
  }, []);
  // ---- SWIPE SETTING FRA LOCALSTORAGE ----
  useEffect(() => {
    const stored = localStorage.getItem("familio_swipe_nav")
    if (stored !== null) setSwipeNavEnabled(stored !== "false")
  }, [])

  // ---- AUTOREFRESH HVER 15. MIN ----
  useEffect(() => {
    const id = setInterval(() => {
      // bare trigge ny henting for aktiv uke
      setNow((d) => new Date(d))
    }, 15 * 60 * 1000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    if (familyName) document.title = `${familyName} | Uke ${weekNumber}`;
  }, [familyName, weekNumber]);
  // ---- LAST KALENDERE ----
  useEffect(() => {
  const load = async () => {
    setAuthed(null); // <- viktig: viser spinner og disabled knapp
    try {
      const r = await fetch("/api/calendars");
      if (r.ok) {
        let data = (await r.json()) as Cal[];

        // API returnerer allerede riktig rekkefølge (inkl. "min kalender øverst" hvis ingen egne prefs).
        // Klienten respekterer sort_order fra API og endrer ikke is_mine-prioriteringen.
        data.sort((a, b) => {
          const aMiddag = (a.summary ?? "").toLowerCase() === "middag";
          const bMiddag = (b.summary ?? "").toLowerCase() === "middag";
          if (aMiddag && !bMiddag) return 1;
          if (!aMiddag && bMiddag) return -1;
          const ao = Number.isFinite(a.sort_order as any) ? (a.sort_order as number) : 100;
          const bo = Number.isFinite(b.sort_order as any) ? (b.sort_order as number) : 100;
          if (ao !== bo) return ao - bo;
          return (a.summary ?? "").localeCompare((b.summary ?? ""), "nb");
        });

        setCals(data);

        // last UI-prefs (header-farge + standardvisning)
        const pr = await fetch("/api/me/ui-prefs", { credentials: "include" });
        const pj = await pr.json().catch(() => ({}));
        setFullHeaderBg(pj.fullcalendarHeaderBg ?? "#17211d");
        const vp = pj.viewPrefs ?? {};
        if (vp.defaultView === "full") { setFullView(true); setMonthView(false); }
        else if (vp.defaultView === "month") { setMonthView(true); setFullView(false); }
        else { setFullView(false); setMonthView(false); }
        if (typeof vp.fullCalFit === "boolean") setFullCalFit(vp.fullCalFit);
        if (typeof vp.fullCalTranspose === "boolean") setFullCalTranspose(vp.fullCalTranspose);

        // Redirect til brukerens foretrukne startside (kun ved første lasting i sesjonen)
        const dp = vp.defaultPage as string | undefined;
        if (dp && dp !== "calendar" && !sessionStorage.getItem("__familio_started")) {
          sessionStorage.setItem("__familio_started", "1");
          const pageUrls: Record<string, string> = {
            ukepenger: "/ukepenger",
            shopping: "/shopping",
            dinner: "/shopping?tab=dinner",
            recipes: "/shopping?tab=recipes",
          };
          const url = pageUrls[dp];
          if (url) { window.location.replace(url); return; }
        }
        sessionStorage.setItem("__familio_started", "1");

        setAuthed(true);
      } else {
        setCals([]);
        setAuthed(false);
      }
    } catch (err) {
      console.error("Feil ved /api/calendars", err);
      setCals([]);
      setAuthed(false);
    }
  };
  load();
}, []);

  
  useEffect(() => {
    const justOpened = modalOpen && !wasModalOpenRef.current

    if (justOpened) {
      // Default hver gang du åpner modalen:
      // - For recurring events betyr det "Kun denne dagen"
      // - For non-recurring/new spiller det ingen rolle, men er konsistent
      setEditScope("single")
    }

    wasModalOpenRef.current = modalOpen
  }, [modalOpen])

 function addDays(d: Date, days: number) {
    const x = new Date(d)
    x.setDate(x.getDate() + days)
    return x
  }

  async function prefetchWeek(date: Date, calendars: Cal[], forceNetwork?: boolean) {
    const s = startOfWeek(date)
    const e = new Date(s)
    e.setDate(s.getDate() + 7)

    const calendarIds = calendars.map((c) => c.id)

    try {
      // Viktig: fetchWeekMap cacher, men oppdaterer IKKE UI-state
      await fetchWeekMap(s, e, calendarIds, forceNetwork ? { forceNetwork: true } : undefined)
    } catch (err) {
      console.error('prefetchWeek feilet', err)
    }
  }

  function prefetchNeighbors(current: Date, calendars: Cal[]) {
    prefetchWeek(addDays(current, -7), calendars)
    prefetchWeek(addDays(current, 7), calendars)
  }

  // ---- LAST EVENTS FOR HELE MÅNEDEN ----
  async function loadEventsForMonth(anchor: Date, calendars: Cal[]) {
    const year = anchor.getFullYear()
    const month = anchor.getMonth()
    const firstOfMonth = new Date(year, month, 1)
    const dow = firstOfMonth.getDay()
    const startOffset = dow === 0 ? 6 : dow - 1
    const gridStart = new Date(year, month, 1 - startOffset)
    const calendarIds = calendars.map((c) => c.id)

    const weekStarts: Date[] = []
    const seen = new Set<string>()
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart)
      d.setDate(d.getDate() + i)
      const ws = startOfWeek(d)
      const key = ws.toISOString().slice(0, 10)
      if (!seen.has(key)) {
        seen.add(key)
        weekStarts.push(ws)
      }
    }

    setEventsLoading(true)
    try {
      const maps = await Promise.all(
        weekStarts.map((ws) => {
          const we = new Date(ws)
          we.setDate(we.getDate() + 7)
          return fetchWeekMap(ws, we, calendarIds)
        })
      )
      const merged: Record<string, GEvent[]> = {}
      for (const cid of calendarIds) {
        const idSeen = new Set<string>()
        merged[cid] = []
        for (const map of maps) {
          for (const e of (map[cid] ?? [])) {
            if (!idSeen.has(e.id)) {
              idSeen.add(e.id)
              merged[cid].push(e)
            }
          }
        }
      }
      setEventsByCal((prev) => ({ ...prev, ...merged }))
    } catch (err) {
      console.error("Feil ved loadEventsForMonth", err)
    } finally {
      setEventsLoading(false)
    }
  }

  // ---- LAST EVENTS FOR AKTIV UKE ----
  async function loadEventsForCurrentWeek(
    current: Date,
    calendars: Cal[],
    opts?: { force?: boolean; silent?: boolean }
  ) {
    const s = startOfWeek(current)
    const e = new Date(s)
    e.setDate(s.getDate() + 7)

    const calendarIds = calendars.map((c) => c.id)
    const key = weekKey(s, e, calendarIds)
    activeWeekKeyRef.current = key
    const cached = weekCacheRef.current.get(key)

    if (cached) setEventsByCal((prev) => ({ ...prev, ...cached.data }))
    if (cached && !opts?.force && (Date.now() - cached.ts) < WEEK_CACHE_TTL_MS) return

    if (!opts?.silent) setEventsLoading(true)
    try {
      const map = await fetchWeekMap(s, e, calendarIds, { forceNetwork: !!opts?.force })
      if (activeWeekKeyRef.current !== key) return
      setEventsByCal((prev) => ({ ...prev, ...map }))
    } catch (err) {
      console.error("Feil ved loadEventsForCurrentWeek", err)
    } finally {
      if (!opts?.silent) setEventsLoading(false)
    }
  }

  async function fetchWeekMap(
    s: Date,
    e: Date,
    calendarIds: string[],
    opts?: { forceNetwork?: boolean }
  ) {
    const key = weekKey(s, e, calendarIds)

    const cached = weekCacheRef.current.get(key)
    const isFresh = cached && (Date.now() - cached.ts) < WEEK_CACHE_TTL_MS

    // ✅ Kun bruk cache hvis vi IKKE tvinger nettverk
    if (!opts?.forceNetwork && isFresh) return cached!.data

    const inflight = inflightRef.current.get(key)
    // ✅ hvis vi tvinger nettverk, må vi IKKE gjenbruke en inflight som kan være startet av prefetch
    if (inflight && !opts?.forceNetwork) return inflight


    // Capture the serial at the moment this fetch starts; bumped by invalidateWeek.
    // If the serial changes before we finish, a newer forced fetch has taken over
    // → skip the cache write so we don't overwrite fresher data with stale results.
    const serialAtStart = cacheWriteSerialRef.current.get(key) ?? 0

    const p = (async () => {
      const res = await fetch("/api/events/listMany", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          calendarIds,
          timeMin: s.toISOString(),
          timeMax: e.toISOString(),
          ...(opts?.forceNetwork ? { noCache: true } : {}),
        }),
      })

      if (!res.ok) throw new Error(await readApiError(res))

      const j = await res.json()
      const map = (j?.itemsByCal ?? {}) as Record<string, GEvent[]>

      for (const cid of calendarIds) {
        if (!Array.isArray(map[cid])) map[cid] = []
      }

      // Only write to cache if our serial is still current (no newer invalidation)
      if ((cacheWriteSerialRef.current.get(key) ?? 0) === serialAtStart) {
        weekCacheRef.current.set(key, { ts: Date.now(), data: map })
      }
      return map
    })().finally(() => {
      inflightRef.current.delete(key)
    })

    inflightRef.current.set(key, p)
    return p
  }

  useEffect(() => {
    if (!authed || !cals.length || monthView) return

    loadEventsForCurrentWeek(now, cals)
    prefetchNeighbors(now, cals)
  }, [authed, now, cals, monthView])

  useEffect(() => {
    if (!authed || !cals.length || !monthView) return
    loadEventsForMonth(now, cals)
  }, [authed, now, cals, monthView])

  function refreshWindow(center: Date) {
    if (!cals.length) return

    const offsets = [-14, -7, 0, 7, 14] // 2 uker bak/fram
    for (const days of offsets) {
      invalidateWeek(addDays(center, days), cals)
    }

    loadEventsForCurrentWeek(center, cals, { force: true })
    // Force-refresh neighbors too so adjacent weeks don't show stale server-cached data
    prefetchWeek(addDays(center, -7), cals, true)
    prefetchWeek(addDays(center, 7), cals, true)
  }

  // ✅ Dette beholder API-et ditt (create/update/delete kaller fortsatt refreshWeek())
  function refreshWeek() {
    refreshWindow(now)
  }



  function invalidateWeek(center: Date, calendars: Cal[]) {
    const s = startOfWeek(center)
    const e = new Date(s)
    e.setDate(s.getDate() + 7)

    const calendarIds = calendars.map((c) => c.id)
    const key = weekKey(s, e, calendarIds)

    weekCacheRef.current.delete(key)
    inflightRef.current.delete(key)
    // Bump serial so any still-running prefetch promise won't overwrite fresh data
    cacheWriteSerialRef.current.set(key, (cacheWriteSerialRef.current.get(key) ?? 0) + 1)
  }



  const weekDays = useMemo(() => {
    const s = startOfWeek(now)
    return [...Array(7)].map((_, i) => new Date(s.getFullYear(), s.getMonth(), s.getDate() + i))
  }, [now])

  const monthGridDays = useMemo(() => {
    const year = now.getFullYear()
    const month = now.getMonth()
    const firstOfMonth = new Date(year, month, 1)
    const dow = firstOfMonth.getDay()
    const startOffset = dow === 0 ? 6 : dow - 1 // Monday = 0
    const gridStart = new Date(year, month, 1 - startOffset)
    return [...Array(42)].map((_, i) => {
      const d = new Date(gridStart)
      d.setDate(d.getDate() + i)
      return d
    })
  }, [now])

    // Hvilke kalendere skal vises (alle eller filtrert på én person) – låste ekskluderes alltid
  const unlockedCals = cals.filter((c) => !c.locked)
  const lockedCals = cals.filter((c) => c.locked)
  const visibleCals = personFilter
    ? unlockedCals.filter((c) => c.id === personFilter)
    : unlockedCals

  async function login() {
  window.location.href = "/login";
  }

  async function logout() {
    await supabaseBrowser.auth.signOut();
    location.reload();
  }


  function slugKey(name: string) {
    return name
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "");
  }

  function getCalColorByName(name: string) {
  const key = slugKey(name);
  const cssVar = `--person-${key}`;

  if (typeof document !== "undefined") {
    const v = getComputedStyle(document.documentElement).getPropertyValue(cssVar).trim();
    if (v) return `var(${cssVar})`;
  }

  // fallback for alle "ukjente"
  return "#6E7A68"; // grågrønn nøytral
}

function getCalColor(calOrName: Cal | string) {
  // ✅ Hvis vi har cal-objekt: bruk per-user farge fra API først
  if (typeof calOrName !== "string") {
    if (calOrName.backgroundColor) return calOrName.backgroundColor;
    return getCalColorByName(calOrName.summary);
  }

  // Ellers: legacy/kun navn
  return getCalColorByName(calOrName);
}



  // ---- ÅPNE MODAL FOR NY AKTIVITET FRA KNAPP ----
  function openNewEmptyModal() {
    setSelected(null)
    setSelectedCalIds([])
    setForm({
      summary: '',
      date: '',
      endDate: '',
      start: '17:00',
      end: '18:00',
      allDay: true,
      location: '',
      description: '',
      repeat: '',
      repeatUntil: '',
    })
    initialRepeatRef.current = '';
    initialRepeatUntilRef.current = '';
    setModalOpen(true)
  }


  // ---- ÅPNE MODAL FRA KLIKK I KALENDER ----
  function openNewModalForDate(calId: string, date: Date) {
    const safe = new Date(date.getFullYear(), date.getMonth(), date.getDate())
    const dayStr = toDateInput(safe)

    setSelected(null)
    setSelectedCalIds([calId])

    setForm({
      summary: '',
      date: dayStr,
      endDate: dayStr,
      start: '10:00',
      end: '21:00',
      allDay: true,
      location: '',
      description: '',
      repeat: '',
      repeatUntil: '',
    })
    initialRepeatRef.current = '';
    initialRepeatUntilRef.current = '';
    setModalOpen(true)
  }

  // ---- VELG EKSISTERENDE EVENT (REDIGER) ----
    function onSelectEvent(calendarId: string, ev: GEvent) {
      setSelected({ event: ev, calendarId })

      const isAllDay = !!ev.start?.date && !!ev.end?.date

      let st: Date
      let en: Date

      if (isAllDay) {
        st = new Date(ev.start.date + 'T00:00:00')
        en = new Date(ev.end.date + 'T00:00:00')
        en.setDate(en.getDate() - 1)
      } else {
        st = new Date(ev.start.dateTime)
        en = new Date(ev.end.dateTime)
      }

      // --- LES repeat_rule / RRULE (gjentakelse) ---
      let repeat: '' | 'weekly' | 'biweekly' | 'monthly' = ''
      let repeatUntil = ''
      initialRepeatRef.current = repeat;
      initialRepeatUntilRef.current = repeatUntil;
      // 1) Supabase: repeat_rule: { frequency: 'weekly'|'biweekly'|'monthly', until?: string|null }
      const rr = (ev as any).repeat_rule
      if (rr && typeof rr === 'object') {
        const f = rr.frequency
        if (f === 'weekly' || f === 'biweekly' || f === 'monthly') repeat = f

        if (rr.until) {
          // kan være 'YYYY-MM-DD' eller ISO timestamp
          repeatUntil = String(rr.until).slice(0, 10)
        }
      }

      // 2) Fallback: Google recurrence (RRULE)
      if (!repeat && ev.recurrence && Array.isArray(ev.recurrence)) {
        const rruleLine = ev.recurrence.find((r: string) => r.startsWith('RRULE:')) as
          | string
          | undefined

        if (rruleLine) {
          const rule = rruleLine.replace('RRULE:', '')
          const parts = Object.fromEntries(
            rule.split(';').map((p) => {
              const [k, v] = p.split('=')
              return [k, v]
            })
          )

          const freq = parts.FREQ
          const interval = parts.INTERVAL ? parseInt(parts.INTERVAL, 10) : 1

          if (freq === 'WEEKLY' && interval === 1) repeat = 'weekly'
          else if (freq === 'WEEKLY' && interval === 2) repeat = 'biweekly'
          else if (freq === 'MONTHLY') repeat = 'monthly'

          if (parts.UNTIL) {
            const u = parts.UNTIL
            const y = u.slice(0, 4)
            const m = u.slice(4, 6)
            const d = u.slice(6, 8)
            repeatUntil = `${y}-${m}-${d}`
          }
        }
      }


      setSelectedCalIds([calendarId])

      setForm({
        summary: ev.summary || '',
        date: toDateInput(st),
        endDate: toDateInput(en),
        start: isAllDay
          ? '10:00'
          : `${String(st.getHours()).padStart(2, '0')}:${String(
              st.getMinutes()
            ).padStart(2, '0')}`,
        end: isAllDay
          ? '21:00'
          : `${String(en.getHours()).padStart(2, '0')}:${String(
              en.getMinutes()
            ).padStart(2, '0')}`,
        allDay: isAllDay,
        location: ev.location || '',
        description: ev.description || '',
        repeat,
        repeatUntil,
      })

      setModalOpen(true)
    }


  // ---- CREATE EVENT (NY) ----
  async function createEvent(e: React.FormEvent) {
    e.preventDefault()
    if (modalBusy) return

    if (!selectedCalIds.length) {
      alert('Velg minst én person')
      return
    }
    if (!form.date) {
      alert('Velg dato')
      return
    }

    if (form.repeat && !form.repeatUntil) {
      alert('Velg sluttdato for gjentakende aktivitet')
      return
    }

    const startDay = new Date(form.date + 'T00:00:00')
    const endDay = new Date((form.endDate || form.date) + 'T00:00:00')

    if (form.allDay) {
      endDay.setDate(endDay.getDate() + 1) // end-exclusive
    } else {
      const [sh, sm] = form.start.split(':').map(Number)
      const [eh, em] = form.end.split(':').map(Number)
      startDay.setHours(sh, sm, 0, 0)
      endDay.setHours(eh, em, 0, 0)
    }

    setModalBusy(true)
    try {
      const results = await Promise.all(
        selectedCalIds.map(async (cid) => {
          const res = await fetch('/api/events/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              calendarId: cid,
              summary: form.summary || 'Aktivitet',
              description: form.description || '',
              location: form.location || '',
              allDay: form.allDay,
              startISO: isoLocal(startDay),
              endISO: isoLocal(endDay),
              repeat: form.repeat || '',
              repeatUntil: form.repeatUntil || '',
            }),
          })

          if (!res.ok) throw new Error(await readApiError(res))
          return true
        })
      )

      if (results.every(Boolean)) {
        setModalOpen(false)
        // Fjern hendelser fra berørte kalendere umiddelbart, slik at foreldede data ikke vises mens server-refresh pågår
        setEventsByCal((prev) => {
          const next = { ...prev }
          for (const cid of selectedCalIds) delete next[cid]
          return next
        })
        refreshWeek()
      }
    } catch (err: any) {
      console.error('Feil ved createEvent', err)
      alert(`Klarte ikke å lagre aktiviteten. ${err?.message ?? ''}`)
    } finally {
      setModalBusy(false)
    }
  }


  function getSelectedInstanceDate() {
  if (!selected) return ''
  const ev = selected.event
  if (ev.start?.date) return String(ev.start.date).slice(0, 10)
  if (ev.start?.dateTime) return String(ev.start.dateTime).slice(0, 10)
  return ''
  }

  async function readApiError(res: Response) {
  try {
    const j = await res.json()
    const requestId = j?.requestId ? ` (requestId: ${j.requestId})` : ''
    const msg = j?.error ? String(j.error) : `HTTP ${res.status}`
    return `${msg}${requestId}`
  } catch {
    return `HTTP ${res.status}`
  }
  }

  // ---- UPDATE EVENT (REDIGER) ----
  async function updateEvent(e: React.FormEvent) {
    e.preventDefault()
    if (!selected) return
    if (modalBusy) return

    const isRecurring = !!(
      selected.event.recurringEventId ||
      selected.event.recurrence ||
      (selected.event as any).repeat_rule
    );

    // scope i UI gjelder bare når det faktisk er serie
    const scope: 'single' | 'series' | 'future' =
      isRecurring ? editScope : 'single'

    const repeatDirty =
    (form.repeat || '') !== (initialRepeatRef.current || '') ||
    (form.repeatUntil || '') !== (initialRepeatUntilRef.current || '');


    // Krev repeatUntil hvis gjentakelse er valgt
    if (form.repeat && !form.repeatUntil) {
      alert('Velg sluttdato for gjentakende aktivitet')
      return
    }

    const startDay = new Date(form.date + 'T00:00:00')
    const endDay = new Date((form.endDate || form.date) + 'T00:00:00')

    if (form.allDay) {
      endDay.setDate(endDay.getDate() + 1)
    } else {
      const [sh, sm] = form.start.split(':').map(Number)
      const [eh, em] = form.end.split(':').map(Number)
      startDay.setHours(sh, sm, 0, 0)
      endDay.setHours(eh, em, 0, 0)
    }

    const payload: any = {
      calendarId: selected.calendarId,
      summary: form.summary,
      location: form.location,
      description: form.description,
      allDay: form.allDay,
      startISO: isoLocal(startDay),
      endISO: isoLocal(endDay),
    };


    if (isRecurring) {
      payload.scope = editScope;
      const rawId = String(selected.event.id || "");
      const fallbackMasterId = rawId.includes("_") ? rawId.split("_")[0] : undefined;

      payload.masterId = selected.event.recurringEventId ?? fallbackMasterId;


      if (scope === 'single' || scope === 'future') {
        payload.instanceDate = getSelectedInstanceDate();
        payload.allDay = form.allDay;
        payload.startISO = isoLocal(startDay);
        payload.endISO = isoLocal(endDay);
      }

      if (scope === 'series' || scope === 'future') {
        // ✅ Bare send repeat hvis bruker faktisk har valgt noe (weekly/biweekly/monthly/daily)
        // Hvis form.repeat er tom: IKKE send => backend beholder master repeat.
        if (form.repeat) {
          payload.repeat = form.repeat;
          payload.repeatUntil = form.repeatUntil || null;
        }
      }
    } else {
      payload.eventId = selected.event.id;
      payload.allDay = form.allDay;
      payload.startISO = isoLocal(startDay);
      payload.endISO = isoLocal(endDay);
      // Støtt å gjøre en enkelt-hendelse gjentakende
      if (form.repeat) {
        payload.repeat = form.repeat;
        payload.repeatUntil = form.repeatUntil || null;
      }
    }

    setModalBusy(true)
    try {
      const res = await fetch('/api/events/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) throw new Error(await readApiError(res))

      // Opprett i ekstra kalendere som ble valgt i tillegg til originalen
      const extraCalIds = selectedCalIds.filter((id) => id !== selected.calendarId)
      if (extraCalIds.length > 0) {
        await Promise.all(
          extraCalIds.map((cid) =>
            fetch('/api/events/create', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                calendarId: cid,
                summary: form.summary || 'Aktivitet',
                description: form.description || '',
                location: form.location || '',
                allDay: form.allDay,
                startISO: isoLocal(startDay),
                endISO: isoLocal(endDay),
                repeat: form.repeat || '',
                repeatUntil: form.repeatUntil || '',
              }),
            })
          )
        )
      }

      setModalOpen(false)
      // Fjern hendelser fra berørte kalendere umiddelbart for å unngå visning av foreldede data
      const affectedCalIds = [selected.calendarId, ...extraCalIds]
      setEventsByCal((prev) => {
        const next = { ...prev }
        for (const cid of affectedCalIds) delete next[cid]
        return next
      })
      setSelected(null)
      refreshWeek()
    } catch (err: any) {
      console.error('Feil ved updateEvent', err)
      alert(`Klarte ikke å lagre endringen. ${err?.message ?? ''}`)
    } finally {
      setModalBusy(false)
    }
  }
  type DeleteScope = "single" | "future" | "series"

  // ---- DELETE EVENT ----
  async function deleteEvent(scope: DeleteScope = "single") {
    if (!selected) return
    if (modalBusy) return

    const isRecurring = !!selected.event.recurringEventId

    const ok = window.confirm(
  scope === 'series'
    ? 'Slette hele serien? Dette kan ikke angres.'
    : scope === 'future'
      ? 'Slette fra og med denne dagen? Dette kan ikke angres.'
      : (isRecurring ? 'Slette denne dagen?' : 'Slette denne avtalen?')
)

    if (!ok) return

    const payload: any = { scope }

    if (isRecurring) {
      payload.masterId = selected.event.recurringEventId

      if (scope === 'single' || scope === 'future') {
        payload.instanceDate = getSelectedInstanceDate()
      }
    } else {
      // vanlig event
      payload.eventId = selected.event.id
    }

    setModalBusy(true)
    try {
      const res = await fetch('/api/events/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) throw new Error(await readApiError(res))

      const deletedCalId = selected.calendarId
      setSelected(null)
      setModalOpen(false)
      // Fjern hendelser fra berørt kalender umiddelbart
      setEventsByCal((prev) => { const next = { ...prev }; delete next[deletedCalId]; return next })
      refreshWeek()
    } catch (err: any) {
      console.error('Feil ved deleteEvent', err)
      alert(`Klarte ikke å slette avtalen. ${err?.message ?? ''}`)
    } finally {
      setModalBusy(false)
    }
  }

  // -------- SWIPE --------
  function handleTouchStart(e: React.TouchEvent) {
    touchStartXRef.current = e.touches[0].clientX
    touchStartYRef.current = e.touches[0].clientY
  }
  function handleTouchEnd(e: React.TouchEvent) {
    if (touchStartXRef.current === null) return
    if (!swipeNavEnabled || modalOpen || showWeekPicker || fullView) {
      touchStartXRef.current = null; touchStartYRef.current = null; return
    }
    const deltaX = e.changedTouches[0].clientX - touchStartXRef.current
    const deltaY = e.changedTouches[0].clientY - (touchStartYRef.current ?? 0)
    touchStartXRef.current = null
    touchStartYRef.current = null
    // Reject diagonal/vertical swipes (scroll intent)
    if (Math.abs(deltaY) > Math.abs(deltaX) * 0.6) return
    if (Math.abs(deltaX) < 60) return
    if (monthView) {
      setNow((d) => { const n = new Date(d); n.setDate(1); n.setMonth(n.getMonth() + (deltaX < 0 ? 1 : -1)); return n })
    } else {
      setNow((d) => { const n = new Date(d); n.setDate(n.getDate() + (deltaX < 0 ? 7 : -7)); return n })
    }
  }

  function navigatePrev() {
    if (monthView) {
      setNow((d) => { const n = new Date(d); n.setDate(1); n.setMonth(n.getMonth() - 1); return n })
    } else {
      setNow((d) => { const n = new Date(d); n.setDate(n.getDate() - 7); return n })
    }
  }
  function navigateNext() {
    if (monthView) {
      setNow((d) => { const n = new Date(d); n.setDate(1); n.setMonth(n.getMonth() + 1); return n })
    } else {
      setNow((d) => { const n = new Date(d); n.setDate(n.getDate() + 7); return n })
    }
  }

  // -------- RENDER --------
 return (
  <div
    onTouchStart={handleTouchStart}
    onTouchEnd={handleTouchEnd}
    style={{
      fontFamily: 'system-ui',
      background: '#010409',
      color: '#e6edf3',
      minHeight: '100vh',
      padding: 12,
      maxWidth: 1400,
      margin: '0 auto',
    }}
  >
    {/* TOP BAR */}
    <div
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 999,
        background: '#010409',
        padding: '10px 0 12px 0',
        display: 'flex',
        gap: 12,
        alignItems: 'center',
        flexWrap: 'wrap',
        borderBottom: '1px solid #30363d',
      }}
    >
      <h1
        style={{
          fontSize: 22,
          fontWeight: 700,
          margin: 0,
          cursor: 'pointer',
          textDecoration: 'underline',
        }}
        onClick={() => setShowWeekPicker(true)}
      >
        {(familyName || "Kalender")} | {monthView
          ? now.toLocaleDateString('no-NO', { month: 'long', year: 'numeric' })
          : `Uke ${weekNumber}`
        }
      </h1>

      <button onClick={() => setNow(new Date())} style={btnSmall}>
        I dag
      </button>

      <button
        onClick={() =>
          setNow((d) => {
            const n = new Date(d)
            if (monthView) { n.setDate(1); n.setMonth(n.getMonth() - 1) }
            else { n.setDate(n.getDate() - 7) }
            return n
          })
        }
        style={btnIcon}
      >
        {IconLeft}
      </button>

      <button
        onClick={() =>
          setNow((d) => {
            const n = new Date(d)
            if (monthView) { n.setDate(1); n.setMonth(n.getMonth() + 1) }
            else { n.setDate(n.getDate() + 7) }
            return n
          })
        }
        style={btnIcon}
      >
        {IconRight}
      </button>

      {/* Høyre-gruppe: dropdowns + loader — marginLeft:auto sørger for at de alltid
          befinner seg på HØYRE side av raden, slik at dropdown med right:0 aldri
          havner utenfor venstre skjermkant ved linjebrekk. */}
      <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>

        {/* "Henter…" indikator i top-bar */}
        {authed === true && eventsLoading && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, opacity: 0.7, fontSize: 13 }}>
            <div style={spinner} />
          </div>
        )}

      </div>

    </div>

    {/* UKEVELGER-MODAL */}
    {showWeekPicker && (
      <>
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.6)',
            zIndex: 999,
          }}
          onClick={() => setShowWeekPicker(false)}
        />
        <div
          style={{
            position: 'fixed',
            top: '18%',
            left: '50%',
            transform: 'translateX(-50%)',
            background: '#0d1117',
            border: '1px solid #30363d',
            borderRadius: 10,
            padding: 20,
            width: '90%',
            maxWidth: 320,
            boxShadow: '0 12px 30px rgba(0,0,0,0.55)',
            zIndex: 1000,
          }}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <h3 style={{ margin: 0, marginBottom: 14, fontSize: 18 }}>Gå til uke</h3>

          <label style={{ display: 'block', marginBottom: 14 }}>
            Ukenummer
            <input
              type="number"
              min={1}
              max={53}
              value={weekInput}
              onChange={(e) => setWeekInput(e.target.value)}
              style={{
                width: '100%',
                marginTop: 6,
                background: '#010409',
                color: '#fff',
                border: '1px solid #30363d',
                borderRadius: 6,
                padding: 8,
                fontSize: 16,
              }}
            />
          </label>

          <button
            style={{
              width: '100%',
              padding: '8px 0',
              background: '#52b375',
              color: '#fff',
              border: '1px solid #3b82f6',
              borderRadius: 8,
              marginBottom: 16,
              cursor: 'pointer',
            }}
            onClick={() => {
              if (!weekInput) return
              const w = parseInt(weekInput, 10)
              const newDate = goToWeek(new Date().getFullYear(), w)
              setNow(newDate)
              setShowWeekPicker(false)
              setWeekInput('')
            }}
          >
            Gå til uke
          </button>

          <div style={{ textAlign: 'center', margin: '10px 0', opacity: 0.65 }}>eller velg dato</div>

          <input
            type="date"
            value={weekDateInput}
            onChange={(e) => setWeekDateInput(e.target.value)}
            style={{
              width: '100%',
              background: '#010409',
              color: '#fff',
              border: '1px solid #30363d',
              borderRadius: 6,
              padding: 8,
              fontSize: 16,
            }}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          />

          <button
            style={{
              width: '100%',
              padding: '8px 0',
              background: '#1f2937',
              color: '#fff',
              border: '1px solid #30363d',
              borderRadius: 8,
              marginTop: 12,
              cursor: 'pointer',
            }}
            onClick={() => {
              if (!weekDateInput) return
              const [y, m, d] = weekDateInput.split('-').map(Number)
              setNow(new Date(y, m - 1, d))
              setShowWeekPicker(false)
              setWeekDateInput('')
            }}
          >
            Gå til dato
          </button>
        </div>
      </>
    )}

    {/* EVENT-MODALEN DIN (behold innholdet slik du har det) */}
    {modalOpen && (() => {
  const isRecurringSelected =
    !!selected && !!(selected.event.recurringEventId || selected.event.recurrence);

  const isSeriesEdit = isRecurringSelected && editScope === "series";
  const disableRepeat = isRecurringSelected && editScope !== "series";

  const multiDay = !!form.date && !!form.endDate && form.endDate !== form.date;

  const lockStyle = (base: React.CSSProperties) => ({
    ...base,
    opacity: isSeriesEdit ? 0.6 : 1,
  });

  const lockStyleHalf = (base: React.CSSProperties) => ({
    ...base,
    width: "50%",
    opacity: isSeriesEdit ? 0.6 : 1,
  });

  return (
    <div
      style={modalBackdrop}
      onClick={() => {
        if (!modalBusy) setModalOpen(false);
      }}
    >
      <div
        style={modalBoxAnimated}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 style={{ marginTop: 0 }}>
          {selected ? "Rediger aktivitet" : "Ny aktivitet"}
        </h3>

        {/* Scope-valg vises kun når valgt event er del av en serie */}
        {isRecurringSelected && (
          <div style={{ marginBottom: 10, fontSize: 13 }}>
            <div style={{ marginBottom: 6 }}>Gjelder endringen</div>

            <label style={{ marginRight: 12 }}>
              <input
                type="radio"
                name="editScope"
                checked={editScope === "single"}
                onChange={() => setEditScope("single")}
              />{" "}
              Kun denne dagen
            </label>

            <label style={{ marginRight: 12 }}>
              <input
                type="radio"
                name="editScope"
                checked={editScope === "future"}
                onChange={() => setEditScope("future")}
              />{" "}
              Fra og med denne dagen
            </label>

            <label>
              <input
                type="radio"
                name="editScope"
                checked={editScope === "series"}
                onChange={() => setEditScope("series")}
              />{" "}
              Hele serien
            </label>
          </div>
        )}

        {isSeriesEdit && (
          <div style={{ marginBottom: 10, fontSize: 12, opacity: 0.75 }}>
            Dato og klokkeslett er låst ved redigering av hele serien. Velg "Kun denne dagen" for å endre én forekomst.
          </div>
        )}

        {editScope === "future" && isRecurringSelected && (
          <div style={{ marginBottom: 10, fontSize: 12, opacity: 0.75 }}>
            Dette vil splitte serien: alt før valgt dato beholdes, og endringen gjelder fra og med denne dagen.
          </div>
        )}

        <form
          onSubmit={selected ? updateEvent : createEvent}
          style={{ display: "grid", gap: 10 }}
        >
          {/* Kalender/Person */}
          {!selected ? (
            <div>
              <div style={{ marginBottom: 4 }}>Kalender / Person</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {cals.map((c) => {
                  const checked = selectedCalIds.includes(c.id);
                  if (c.locked) {
                    return (
                      <span
                        key={c.id}
                        title="Krever abonnement"
                        style={{ display: "flex", alignItems: "center", gap: 5, padding: "4px 10px", borderRadius: 999, border: "1px solid #30363d", background: "#0d1117", color: "#8b949e", fontSize: 13, cursor: "not-allowed", opacity: 0.6 }}
                      >
                        🔒 {c.summary}
                      </span>
                    );
                  }
                  return (
                    <label
                      key={c.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "4px 10px",
                        borderRadius: 999,
                        border: "1px solid #30363d",
                        background: checked ? getCalColor(c) : "#020617",
                        color: "var(--person-text)",
                        cursor: "pointer",
                        fontSize: 13,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        style={{ accentColor: "#52b375" }}
                        onChange={() => {
                          setSelectedCalIds((prev) =>
                            prev.includes(c.id)
                              ? prev.filter((id) => id !== c.id)
                              : [...prev, c.id]
                          );
                        }}
                      />
                      {c.summary}
                    </label>
                  );
                })}
              </div>
            </div>
          ) : (
            <div>
              <div style={{ marginBottom: 4 }}>Kalender / Person</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {cals.map((c) => {
                  const isOriginal = c.id === selected?.calendarId;
                  const checked = selectedCalIds.includes(c.id);
                  if (c.locked && !isOriginal) {
                    return (
                      <span
                        key={c.id}
                        title="Krever abonnement"
                        style={{ display: "flex", alignItems: "center", gap: 5, padding: "4px 10px", borderRadius: 999, border: "1px solid #30363d", background: "#0d1117", color: "#8b949e", fontSize: 13, cursor: "not-allowed", opacity: 0.6 }}
                      >
                        🔒 {c.summary}
                      </span>
                    );
                  }
                  return (
                    <label
                      key={c.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "4px 10px",
                        borderRadius: 999,
                        border: "1px solid #30363d",
                        background: checked ? getCalColor(c) : "#020617",
                        color: "var(--person-text)",
                        cursor: isOriginal ? "default" : "pointer",
                        fontSize: 13,
                        opacity: isOriginal ? 0.85 : 1,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isOriginal}
                        style={{ accentColor: "#52b375" }}
                        onChange={() => {
                          if (isOriginal) return;
                          setSelectedCalIds((prev) =>
                            prev.includes(c.id)
                              ? prev.filter((id) => id !== c.id)
                              : [...prev, c.id]
                          );
                        }}
                      />
                      {c.summary}
                      {isOriginal && (
                        <span style={{ fontSize: 11, opacity: 0.6, marginLeft: 2 }}>(original)</span>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tittel */}
          <label>
            Tittel
            <input
              value={form.summary}
              onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
              placeholder="Hva skjer?"
              style={inputStyle}
            />
          </label>

          {/* Dato */}
          <label>
            Dato
            <input
              type="date"
              value={form.date}
              disabled={isSeriesEdit}
              onChange={(e) =>
                setForm((f) => {
                  const date = e.target.value;
                  const endDate = f.endDate || date;
                  const nextEndDate = endDate < date ? date : endDate;
                  const nextMultiDay = nextEndDate !== date;
                  return {
                    ...f,
                    date,
                    endDate: nextEndDate,
                    allDay: nextMultiDay ? true : f.allDay,
                  };
                })
              }
              required
              style={lockStyle(inputStyle)}
            />
          </label>

          {/* Sluttdato */}
          <label>
            Sluttdato
            <input
              type="date"
              value={form.endDate}
              disabled={isSeriesEdit}
              onChange={(e) =>
                setForm((f) => {
                  const endDate = e.target.value || f.date;
                  const date = f.date || endDate;
                  const nextEndDate = endDate < date ? date : endDate;
                  const nextMultiDay = nextEndDate !== date;
                  return {
                    ...f,
                    endDate: nextEndDate,
                    allDay: nextMultiDay ? true : f.allDay,
                  };
                })
              }
              style={lockStyle(inputStyle)}
            />
          </label>

          {/* Hele dagen (skjul hvis flerdagers) */}
          {!multiDay && (
            <label>
              Hele dagen
              <input
                type="checkbox"
                checked={form.allDay}
                disabled={isSeriesEdit}
                onChange={(e) => setForm((f) => ({ ...f, allDay: e.target.checked }))}
                style={{
                  marginLeft: 8,
                  accentColor: "#52b375",
                  opacity: isSeriesEdit ? 0.6 : 1,
                }}
              />
            </label>
          )}

          {/* Tid (kun hvis ikke allDay og ikke multiDay) */}
          {!form.allDay && !multiDay && (
            <>
              <label>
                Start
                <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                  <select
                    value={(form.start || "10:00").split(":")[0]}
                    disabled={isSeriesEdit}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        start: `${e.target.value}:${(f.start || "10:00").split(":")[1] || "00"}`,
                      }))
                    }
                    style={lockStyleHalf(inputStyle)}
                  >
                    {HOURS.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>

                  <select
                    value={(form.start || "10:00").split(":")[1] || "00"}
                    disabled={isSeriesEdit}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        start: `${(f.start || "10:00").split(":")[0] || "00"}:${e.target.value}`,
                      }))
                    }
                    style={lockStyleHalf(inputStyle)}
                  >
                    {MINUTES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </label>

              <label>
                Slutt
                <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                  <select
                    value={normalizeToMinuteOptions(form.end || "21:00", "21:00").split(":")[0]}
                    disabled={isSeriesEdit}
                    onChange={(e) =>
                      setForm((f) => {
                        const current = normalizeToMinuteOptions(f.end || "21:00", "21:00");
                        const minutes = current.split(":")[1];
                        return { ...f, end: `${e.target.value}:${minutes}` };
                      })
                    }
                    style={lockStyleHalf(inputStyle)}
                  >
                    {HOURS.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>

                  <select
                    value={normalizeToMinuteOptions(form.end || "21:00", "21:00").split(":")[1]}
                    disabled={isSeriesEdit}
                    onChange={(e) =>
                      setForm((f) => {
                        const current = normalizeToMinuteOptions(f.end || "21:00", "21:00");
                        const hours = current.split(":")[0];
                        return { ...f, end: `${hours}:${e.target.value}` };
                      })
                    }
                    style={lockStyleHalf(inputStyle)}
                  >
                    {MINUTES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </label>
            </>
          )}

          {/* AVANSERT (Detaljer, sted, gjenta) */}
          <div style={{ marginTop: 4 }}>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              style={{
                width: "100%",
                textAlign: "left",
                padding: "10px 10px",
                borderRadius: 10,
                border: "1px solid #30363d",
                background: "#0b1220",
                color: "#e6edf3",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                fontWeight: 600,
              }}
            >
              <span>Avansert</span>
              <span style={{ opacity: 0.8 }}>{showAdvanced ? "▾" : "▸"}</span>
            </button>

            {showAdvanced && (
              <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
                {/* Detaljer */}
                <label>
                  Detaljer
                  <textarea
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    placeholder="Valgfritt…"
                    style={{ ...inputStyle, minHeight: 80 }}
                  />
                </label>

                {/* Sted */}
                <label>
                  Sted
                  <input
                    value={form.location}
                    onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                    placeholder="Valgfritt…"
                    style={inputStyle}
                  />
                </label>

                {/* Gjenta */}
                <label>
                  Gjenta
                  <select
                    value={form.repeat || ""}
                    disabled={disableRepeat}
                    onChange={(e) => {
                      const v = e.target.value as "" | "weekly" | "biweekly" | "monthly";
                      setForm((f) => ({
                        ...f,
                        repeat: v,
                        repeatUntil: v ? f.repeatUntil : "",
                      }));
                      // Hvis bruker velger gjenta: åpne avansert så repeatUntil blir synlig
                      if (v) setShowAdvanced(true);
                    }}
                    style={{ ...inputStyle, opacity: disableRepeat ? 0.6 : 1 }}
                  >
                    <option value="">Ingen</option>
                    <option value="weekly">Hver uke</option>
                    <option value="biweekly">Hver 14. dag</option>
                    <option value="monthly">Hver måned</option>
                  </select>

                  {disableRepeat && (
                    <div style={{ fontSize: 12, opacity: 0.7, marginTop: 4 }}>
                      Gjentakelse kan kun endres når du velger "Hele serien".
                    </div>
                  )}
                </label>

                {/* Repeat-until */}
                {!!form.repeat && (
                  <label>
                    Sluttdato for gjentakelse
                    <input
                      type="date"
                      value={form.repeatUntil || ""}
                      disabled={disableRepeat}
                      onChange={(e) => setForm((f) => ({ ...f, repeatUntil: e.target.value }))}
                      required
                      style={{ ...inputStyle, opacity: disableRepeat ? 0.6 : 1 }}
                    />
                    <div style={{ fontSize: 12, opacity: 0.7, marginTop: 4 }}>
                      Serien stopper etter denne datoen.
                    </div>
                  </label>
                )}
              </div>
            )}
          </div>

          {/* Actions */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
            <button
              type="submit"
              style={{
                ...btnSmall,
                opacity: modalBusy ? 0.6 : 1,
                pointerEvents: modalBusy ? "none" : "auto",
              }}
              disabled={modalBusy}
            >
              {modalBusy ? "Lagrer..." : selected ? "Lagre endringer" : "Lagre"}
            </button>

            {selected && !selected.event.recurringEventId && (
              <button
                type="button"
                onClick={() => deleteEvent("single")}
                style={{
                  ...btnDelete,
                  opacity: modalBusy ? 0.6 : 1,
                  pointerEvents: modalBusy ? "none" : "auto",
                }}
                disabled={modalBusy}
              >
                Slett
              </button>
            )}

              {selected && (selected.event.recurringEventId || selected.event.recurrence) && (
              <>
                <button
                  type="button"
                  onClick={() => deleteEvent("single")}
                  style={{
                    ...btnSmall,
                    opacity: modalBusy ? 0.6 : 1,
                    pointerEvents: modalBusy ? "none" : "auto",
                  }}
                  disabled={modalBusy}
                >
                  Slett denne dagen
                </button>

                <button
                  type="button"
                  onClick={() => deleteEvent("future")}
                  style={{
                    ...btnSmall,
                    opacity: modalBusy ? 0.6 : 1,
                    pointerEvents: modalBusy ? "none" : "auto",
                  }}
                  disabled={modalBusy}
                >
                  Slett fra og med denne dagen
                </button>

                <button
                  type="button"
                  onClick={() => deleteEvent("series")}
                  style={{
                    ...btnDelete,
                    opacity: modalBusy ? 0.6 : 1,
                    pointerEvents: modalBusy ? "none" : "auto",
                  }}
                  disabled={modalBusy}
                >
                  Slett hele serien
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setModalOpen(false)}
              style={{
                ...btnSmall,
                opacity: modalBusy ? 0.6 : 1,
                pointerEvents: modalBusy ? "none" : "auto",
              }}
              disabled={modalBusy}
            >
              Avbryt
            </button>
          </div>
        </form>
      </div>
    </div>
  );
})()}

    {/* FAB — Innstillinger/filter */}
    <div style={{ position: 'fixed', bottom: 80, right: 20, zIndex: 200 }}>
      {viewMenuOpen && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 199 }} onClick={() => setViewMenuOpen(false)} />
          <div style={{
            position: 'absolute',
            bottom: 'calc(100% + 8px)',
            right: 0,
            background: '#0d1117',
            border: '1px solid #30363d',
            borderRadius: 10,
            padding: 6,
            zIndex: 200,
            minWidth: 190,
            display: 'grid',
            gap: 2,
            boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
          }}>
            <button
              onClick={() => { openNewEmptyModal(); setViewMenuOpen(false); }}
              disabled={authed !== true}
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderRadius: 7, border: 'none', background: 'none', color: '#e6edf3', cursor: authed === true ? 'pointer' : 'default', fontSize: 14, width: '100%', opacity: authed === true ? 1 : 0.4 }}
            >
              {IconPlus} Ny aktivitet
            </button>
            <button
              onClick={() => { setMonthView(false); setFullView(false); setViewMenuOpen(false); }}
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderRadius: 7, border: 'none', background: !monthView && !fullView ? '#1f2937' : 'none', color: '#e6edf3', cursor: 'pointer', fontSize: 14, width: '100%' }}
            >
              {IconCalendarWeek}
              Personvisning
            </button>
            <button
              onClick={() => { setMonthView(false); setFullView(true); setViewMenuOpen(false); }}
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderRadius: 7, border: 'none', background: !monthView && fullView ? '#1f2937' : 'none', color: '#e6edf3', cursor: 'pointer', fontSize: 14, width: '100%' }}
            >
              {IconCalendarFull}
              Ukevisning
            </button>
            <button
              onClick={() => { setMonthView(true); setFullView(false); setViewMenuOpen(false); }}
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderRadius: 7, border: 'none', background: monthView ? '#1f2937' : 'none', color: '#e6edf3', cursor: 'pointer', fontSize: 14, width: '100%' }}
            >
              {IconCalendarMonth}
              Månedvisning
            </button>
            <button
              onClick={() => { setBubbleMode((v) => !v); setViewMenuOpen(false); }}
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderRadius: 7, border: 'none', background: 'none', color: '#e6edf3', cursor: 'pointer', fontSize: 14, width: '100%' }}
            >
              {bubbleMode ? IconStripe : IconBubble}
              {bubbleMode ? 'Stripevisning' : 'Bobblevisning'}
            </button>
          </div>
        </>
      )}
      <button
        onClick={() => setViewMenuOpen((v) => !v)}
        style={{ ...btnIcon, width: 40, height: 40, borderRadius: '50%', background: viewMenuOpen ? '#2d3748' : '#1a1f2b', boxShadow: '0 4px 16px rgba(0,0,0,0.5)' }}
        title="Innstillinger"
      >
        {IconSliders}
      </button>
    </div>

    {/* SKELETON / LOADING-PLACEHOLDER */}
    {(authed === null || (authed === true && cals.length > 0 && eventsLoading && Object.keys(eventsByCal).length === 0)) && (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 8 }}>
        {[...Array(1)].map((_, i) => (
          <div key={i} style={{ border: '2px solid #30363d', borderRadius: 12, padding: 8, background: '#0d1117' }}>
            {/* Navn-placeholder */}
            <div style={{ width: 120, height: 14, borderRadius: 6, background: '#30363d', marginBottom: 10, animation: 'pulse 1.4s ease-in-out infinite' }} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 6 }}>
              {[...Array(7)].map((_, j) => (
                <div key={j} style={{ borderRadius: 8, minHeight: 150, background: '#161b22', border: '1px solid #30363d' }}>
                  {/* Dato-placeholder */}
                  <div style={{ width: 70, height: 11, borderRadius: 4, background: '#30363d', margin: '8px 6px 10px', animation: `pulse 1.4s ease-in-out ${j * 0.08}s infinite` }} />
                  {/* Event-placeholders */}
                  {j % 3 !== 2 && <div style={{ width: '80%', height: 22, borderRadius: 5, background: '#30363d', margin: '0 6px 4px', animation: `pulse 1.4s ease-in-out ${j * 0.08 + 0.2}s infinite` }} />}
                  {j % 5 === 0 && <div style={{ width: '60%', height: 22, borderRadius: 5, background: '#30363d', margin: '0 6px', animation: `pulse 1.4s ease-in-out ${j * 0.08 + 0.4}s infinite` }} />}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    )}

    {/* PERSON-VISNING */}
    {authed && !fullView && !monthView && (
      <div style={{ position: 'relative' }}>
      {/* Pil-navigasjon — trykk på siden */}
      <button onClick={navigatePrev} aria-label="Forrige uke" style={{
        position: 'absolute', left: -4, top: 0, bottom: 0, width: 28, zIndex: 10,
        background: 'transparent', border: 'none', cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: '#8b949e', fontSize: 18, opacity: 0.5,
        transition: 'opacity 0.15s',
      }}
        onMouseEnter={e => (e.currentTarget.style.opacity = '1')}
        onMouseLeave={e => (e.currentTarget.style.opacity = '0.5')}
      >‹</button>
      <button onClick={navigateNext} aria-label="Neste uke" style={{
        position: 'absolute', right: -4, top: 0, bottom: 0, width: 28, zIndex: 10,
        background: 'transparent', border: 'none', cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: '#8b949e', fontSize: 18, opacity: 0.5,
        transition: 'opacity 0.15s',
      }}
        onMouseEnter={e => (e.currentTarget.style.opacity = '1')}
        onMouseLeave={e => (e.currentTarget.style.opacity = '0.5')}
      >›</button>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {visibleCals.map((cal) => {
          const evs = eventsByCal[cal.id] || []
          const color = getCalColor(cal)
          return (
            <div
              key={cal.id}
              style={{
                border: `2px solid ${color}`,
                borderRadius: 12,
                padding: 8,
                background: '#0d1117',
              }}
            >
              <h2
                onClick={() => setPersonFilter((prev) => prev === cal.id ? null : cal.id)}
                style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16, cursor: 'pointer', userSelect: 'none', margin: '0 0 8px 0' }}
                title={personFilter === cal.id ? 'Klikk for å vise alle' : 'Klikk for å isolere denne kalenderen'}
              >
                <div style={{ width: 10, height: 10, borderRadius: 999, background: color, flexShrink: 0 }} />
                {cal.summary}
                {personFilter === cal.id && (
                  <span style={{ fontSize: 11, opacity: 0.6, marginLeft: 4 }}>× vis alle</span>
                )}
              </h2>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
                  gap: 6,
                }}
              >
                {weekDays.map((d) => {
                  const key = d.toISOString().slice(0, 10)
                  const today = new Date().toDateString() === d.toDateString()

                  const dayEvents = evs.filter((e: any) => {
                    const range = getEventRange(e)
                    if (!range) return false
                    const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate())
                    const dayEnd = new Date(dayStart)
                    dayEnd.setDate(dayEnd.getDate() + 1)
                    return range.start < dayEnd && range.end > dayStart
                  })

                  return (
                    <div
                      key={key}
                      onClick={() => openNewModalForDate(cal.id, d)}
                      style={{
                        border: today ? `2px solid ${color}` : '1px solid #30363d',
                        borderRadius: 8,
                        padding: 6,
                        minHeight: 150,
                        paddingBottom: 12,
                        background: today ? '#161b22' : '#0d1117',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontWeight: 700, marginBottom: 4, fontSize: 13 }}>
                        {d.toLocaleDateString('no-NO', { weekday: 'short', day: '2-digit', month: 'short' })}
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {dayEvents.map((e: any) => (
                          <div
                            key={e.id}
                            onClick={(ev) => {
                              ev.stopPropagation()
                              onSelectEvent(cal.id, e)
                            }}
                            style={{ borderRadius: 6, padding: '4px 6px', cursor: 'pointer', color: '#ffffff' }}
                          >
                            <div
                              style={{
                                fontSize: 12,
                                padding: '4px 6px',
                                marginBottom: 4,
                                borderRadius: 6,
                                cursor: 'pointer',
                                ...(bubbleMode
                                  ? {
                                      background: color,
                                      color: 'var(--person-text)',
                                      border: '1px solid transparent',
                                    }
                                  : {
                                      background: '#0d1117',
                                      color: 'var(--person-text)',
                                      border: '1px solid #30363d',
                                      borderLeft: `3px solid ${color}`,
                                    }),
                              }}
                            >
                              {e.summary}
                              <div style={{ fontSize: 11 }}>{fmtTimeRange(e)}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}

        {/* Låste kalendere (freemium) */}
        {lockedCals.length > 0 && (
          <div style={{ border: '1px dashed #30363d', borderRadius: 12, padding: 14, opacity: 0.7 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span style={{ fontSize: 15 }}>🔒</span>
              <span style={{ fontSize: 14, fontWeight: 600, color: '#8b949e' }}>
                {lockedCals.length === 1
                  ? `${lockedCals[0].summary} er låst`
                  : `${lockedCals.length} kalendere er låst`}
              </span>
            </div>
            <div style={{ fontSize: 13, color: '#8b949e', marginBottom: 10 }}>
              Gratis-planen gir tilgang til én kalender. Oppgrader for å bruke alle.
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {lockedCals.map((c) => (
                <span key={c.id} style={{ fontSize: 12, padding: '3px 10px', borderRadius: 999, border: '1px solid #30363d', color: '#8b949e', background: '#0d1117' }}>
                  {c.summary}
                </span>
              ))}
            </div>
            <a href="/billing" style={{ fontSize: 13, color: '#52b375', textDecoration: 'none' }}>Se abonnementer →</a>
          </div>
        )}
      </div>
      </div>
    )}

    {/* FULLKALENDER */}
    {authed && fullView && !monthView && (
      <div style={{ marginTop: 8 }}>
        {/* Tilpass- og transponer-toggle */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginBottom: 6 }}>
          <button
            onClick={() => setFullCalTranspose((v) => !v)}
            title={fullCalTranspose ? 'Dager som rader' : 'Dager som kolonner'}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '4px 10px', borderRadius: 6, border: '1px solid #30363d',
              background: fullCalTranspose ? '#1f6feb22' : '#0d1117',
              color: fullCalTranspose ? '#58a6ff' : '#8b949e',
              cursor: 'pointer', fontSize: 12,
            }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor" style={{ width: 14, height: 14 }}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
            </svg>
            {fullCalTranspose ? 'Snudd' : 'Snu'}
          </button>
          <button
            onClick={() => setFullCalFit((v) => !v)}
            title={fullCalFit ? 'Bytt til fri bredde' : 'Tilpass til skjermbredde'}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '4px 10px', borderRadius: 6, border: '1px solid #30363d',
              background: fullCalFit ? '#1f6feb22' : '#0d1117',
              color: fullCalFit ? '#58a6ff' : '#8b949e',
              cursor: 'pointer', fontSize: 12,
            }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="2" stroke="currentColor" style={{ width: 14, height: 14 }}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
            </svg>
            {fullCalFit ? 'Tilpasset' : 'Tilpass'}
          </button>
        </div>
        <div style={{ overflowX: fullCalFit ? 'hidden' : 'auto' }}>
        {(() => {
          // ---- Hjelpefunksjon: rendrer en hendelses-celle ----
          function EventCell({ cal, d, isToday }: { cal: Cal; d: Date; isToday: boolean }) {
            const evs = eventsByCal[cal.id] || []
            const color = getCalColor(cal)
            const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate())
            const dayEnd = new Date(dayStart); dayEnd.setDate(dayEnd.getDate() + 1)
            const dayEvents = evs.filter((e: any) => {
              const range = getEventRange(e)
              return range && range.start < dayEnd && range.end > dayStart
            })
            return (
              <td
                onClick={() => openNewModalForDate(cal.id, d)}
                style={{
                  border: isToday ? '1px solid #ffffff' : '1px solid #4b5563',
                  padding: fullCalFit ? '6px 3px 16px' : '10px 6px 30px 6px',
                  minHeight: 120,
                  ...(fullCalFit ? { minWidth: 0, overflow: 'hidden', maxWidth: 0 } : { minWidth: 80 }),
                  cursor: 'pointer',
                  verticalAlign: 'top',
                  background: '#0d1117',
                }}
              >
                {dayEvents.map((e: any) => (
                  <div
                    key={e.id}
                    onClick={(ev) => { ev.stopPropagation(); onSelectEvent(cal.id, e) }}
                    title={e.summary}
                    style={fullCalFit ? {
                      display: 'flex', alignItems: 'center', gap: 3,
                      marginBottom: 2, padding: '1px 3px', borderRadius: 3,
                      background: color, cursor: 'pointer', overflow: 'hidden', minWidth: 0,
                    } : {
                      marginBottom: 6, padding: '4px 6px', borderRadius: 6,
                      cursor: 'pointer', fontSize: 12,
                      ...(bubbleMode
                        ? { background: color, color: 'var(--person-text)' }
                        : { background: '#0d1117', color: 'var(--person-text)', border: '1px solid #30363d', borderLeft: `3px solid ${color}` }),
                    }}
                  >
                    {fullCalFit ? (
                      <span style={{ fontSize: 9, fontWeight: 500, color: 'var(--person-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, lineHeight: '1.4' }}>
                        {e.summary}
                      </span>
                    ) : (
                      <>
                        <div style={{ fontWeight: 600 }}>{e.summary}</div>
                        <div style={{ fontSize: 11 }}>{fmtTimeRange(e)}</div>
                      </>
                    )}
                  </div>
                ))}
              </td>
            )
          }

          const thStyle = (active?: boolean): React.CSSProperties => ({
            border: active ? '1px solid #ffffff' : '1px solid #4b5563',
            padding: fullCalFit ? '4px 3px' : '6px 8px',
            textAlign: 'center',
            background: fullHeaderBg,
            cursor: 'pointer',
            userSelect: 'none',
            overflow: 'hidden',
            whiteSpace: 'nowrap',
          })

          function dayLabel(d: Date) {
            if (fullCalFit) return d.toLocaleDateString('no-NO', { weekday: 'narrow' }).toUpperCase().charAt(0) + ' ' + d.getDate()
            return d.toLocaleDateString('no-NO', { weekday: 'long', day: '2-digit', month: 'short' })
          }

          function calLabel(cal: Cal) {
            if (fullCalFit) return cal.summary.slice(0, 3)
            return cal.summary
          }

          const tableStyle: React.CSSProperties = {
            borderCollapse: 'separate', borderSpacing: '0px',
            width: '100%', fontSize: 14,
            ...(fullCalFit ? { tableLayout: 'fixed' } : { minWidth: 600 }),
          }

          if (!fullCalTranspose) {
            // Standard: dager = rader, kalendere = kolonner
            return (
              <table style={tableStyle}>
                <thead>
                  <tr>
                    <th style={{ ...thStyle(), textAlign: 'left' }}>Uke: {weekNumber}</th>
                    {visibleCals.map((cal) => (
                      <th key={cal.id} onClick={() => setPersonFilter((p) => p === cal.id ? null : cal.id)}
                        title={personFilter === cal.id ? 'Klikk for å vise alle' : 'Klikk for å isolere denne kalenderen'}
                        style={thStyle()}>
                        {calLabel(cal)}
                        {personFilter === cal.id && <span style={{ fontSize: 10, opacity: 0.6, marginLeft: 4 }}>× alle</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {weekDays.map((d) => {
                    const isToday = new Date().toDateString() === d.toDateString()
                    return (
                      <tr key={d.toDateString()}>
                        <td style={{ border: isToday ? '1px solid #ffffff' : '1px solid #4b5563', padding: fullCalFit ? '4px 5px' : '6px 8px', background: fullHeaderBg, whiteSpace: 'nowrap', fontWeight: isToday ? 700 : 400, fontSize: fullCalFit ? 11 : 14 }}>
                          {dayLabel(d)}
                        </td>
                        {visibleCals.map((cal) => <EventCell key={cal.id} cal={cal} d={d} isToday={isToday} />)}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )
          } else {
            // Transponert: kalendere = rader, dager = kolonner
            return (
              <table style={tableStyle}>
                <thead>
                  <tr>
                    <th style={{ ...thStyle(), textAlign: 'left' }}>Uke: {weekNumber}</th>
                    {weekDays.map((d) => {
                      const isToday = new Date().toDateString() === d.toDateString()
                      return (
                        <th key={d.toDateString()} style={{ ...thStyle(isToday), fontWeight: isToday ? 700 : 400 }}>
                          {dayLabel(d)}
                        </th>
                      )
                    })}
                  </tr>
                </thead>
                <tbody>
                  {visibleCals.map((cal) => (
                    <tr key={cal.id}>
                      <td
                        onClick={() => setPersonFilter((p) => p === cal.id ? null : cal.id)}
                        title={personFilter === cal.id ? 'Klikk for å vise alle' : 'Klikk for å isolere denne kalenderen'}
                        style={{ border: '1px solid #4b5563', padding: fullCalFit ? '4px 5px' : '6px 8px', background: fullHeaderBg, whiteSpace: 'nowrap', cursor: 'pointer', userSelect: 'none', fontWeight: 600, fontSize: fullCalFit ? 11 : 14 }}
                      >
                        {calLabel(cal)}
                        {personFilter === cal.id && <span style={{ fontSize: 10, opacity: 0.6, marginLeft: 4 }}>× alle</span>}
                      </td>
                      {weekDays.map((d) => {
                        const isToday = new Date().toDateString() === d.toDateString()
                        return <EventCell key={d.toDateString()} cal={cal} d={d} isToday={isToday} />
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          }
        })()}
        {lockedCals.length > 0 && (
          <div style={{ marginTop: 10, padding: '8px 12px', border: '1px dashed #30363d', borderRadius: 8, fontSize: 13, color: '#8b949e', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span>🔒</span>
            <span>{lockedCals.map(c => c.summary).join(', ')} er skjult (gratis-plan).</span>
            <a href="/billing" style={{ color: '#52b375', textDecoration: 'none' }}>Oppgrader →</a>
          </div>
        )}
        </div>
      </div>
    )}

    {/* MÅNEDVISNING */}
    {authed && monthView && (
      <div style={{ position: 'relative', marginTop: 8 }}>
      <button onClick={navigatePrev} aria-label="Forrige måned" style={{
        position: 'absolute', left: 0, top: 0, bottom: 0, width: 28, zIndex: 10,
        background: 'transparent', border: 'none', cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: '#8b949e', fontSize: 18, opacity: 0.5,
        transition: 'opacity 0.15s',
      }}
        onMouseEnter={e => (e.currentTarget.style.opacity = '1')}
        onMouseLeave={e => (e.currentTarget.style.opacity = '0.5')}
      >‹</button>
      <button onClick={navigateNext} aria-label="Neste måned" style={{
        position: 'absolute', right: 0, top: 0, bottom: 0, width: 28, zIndex: 10,
        background: 'transparent', border: 'none', cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: '#8b949e', fontSize: 18, opacity: 0.5,
        transition: 'opacity 0.15s',
      }}
        onMouseEnter={e => (e.currentTarget.style.opacity = '1')}
        onMouseLeave={e => (e.currentTarget.style.opacity = '0.5')}
      >›</button>
      <div style={{ userSelect: 'none', marginLeft: -12, marginRight: -12 }}>
        {/* Dag-headers */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, 1fr)',
          gap: 1,
          marginBottom: 1,
        }}>
          {['M', 'T', 'O', 'T', 'F', 'L', 'S'].map((d, i) => (
            <div key={i} style={{
              textAlign: 'center',
              padding: '4px 0',
              fontSize: 11,
              fontWeight: 600,
              color: '#8b949e',
              letterSpacing: 0.5,
            }}>
              {d}
            </div>
          ))}
        </div>

        {/* Rutenett — gruppert per uke med ukenummer på linjene */}
        <div style={{ border: '1px solid #21262d', borderRadius: 10, overflow: 'hidden' }}>
          {Array.from({ length: 6 }, (_, weekIdx) => {
            const weekSlice = monthGridDays.slice(weekIdx * 7, weekIdx * 7 + 7)
            const weekNum = getWeekNumber(weekSlice[0])
            return (
              <React.Fragment key={weekIdx}>
                {/* Ukenummer på separator-linjen */}
                <div style={{ position: 'relative', height: 13, background: '#010409', display: 'flex', alignItems: 'center' }}>
                  <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 1, background: '#21262d' }} />
                  <span style={{ position: 'relative', zIndex: 1, fontSize: 9, color: '#4b5563', paddingLeft: 4, paddingRight: 3, background: '#010409', lineHeight: 1, fontWeight: 500 }}>
                    {weekNum}
                  </span>
                </div>

                {/* Dager i denne uken */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 1, background: '#21262d' }}>
                  {weekSlice.map((d) => {
                    const isCurrentMonth = d.getMonth() === now.getMonth()
                    const isToday = d.toDateString() === new Date().toDateString()
                    const dateKey = d.toISOString().slice(0, 10)
                    const isExpanded = expandedDayKeys.has(dateKey)

                    const dayEvents: Array<{ event: GEvent; cal: Cal }> = []
                    for (const cal of visibleCals) {
                      const evs = eventsByCal[cal.id] || []
                      for (const e of evs) {
                        const range = getEventRange(e)
                        if (!range) continue
                        const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate())
                        const dayEnd = new Date(dayStart)
                        dayEnd.setDate(dayEnd.getDate() + 1)
                        if (range.start < dayEnd && range.end > dayStart) dayEvents.push({ event: e, cal })
                      }
                    }
                    dayEvents.sort((a, b) => (getEventRange(a.event)?.start.getTime() ?? 0) - (getEventRange(b.event)?.start.getTime() ?? 0))

                    const maxVisible = isExpanded ? dayEvents.length : 3
                    const overflow = dayEvents.length - maxVisible

                    return (
                      <div
                        key={dateKey}
                        onClick={() => { const firstCal = visibleCals[0]; if (firstCal) openNewModalForDate(firstCal.id, d) }}
                        style={{ background: '#0d1117', minHeight: 72, padding: '3px 2px 4px', cursor: 'pointer', opacity: isCurrentMonth ? 1 : 0.35, boxSizing: 'border-box', minWidth: 0, overflow: 'hidden', width: '100%' }}
                      >
                        {/* Dato-sirkel */}
                        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 2 }}>
                          <span style={{ width: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', fontSize: 11, fontWeight: isToday ? 700 : 400, background: isToday ? '#ef4444' : 'transparent', color: isToday ? '#fff' : isCurrentMonth ? '#e6edf3' : '#8b949e', lineHeight: 1 }}>
                            {d.getDate()}
                          </span>
                        </div>

                        {/* Hendelser */}
                        {dayEvents.slice(0, maxVisible).map(({ event: e, cal }) => {
                          const color = getCalColor(cal)
                          return (
                            <div key={e.id + cal.id} onClick={(ev) => { ev.stopPropagation(); onSelectEvent(cal.id, e) }} title={e.summary}
                              style={{ display: 'flex', alignItems: 'center', gap: 3, marginBottom: 2, padding: '1px 3px', borderRadius: 3, background: color, cursor: 'pointer', overflow: 'hidden', minWidth: 0, maxWidth: '100%' }}>
                              <span style={{ fontSize: 9, fontWeight: 500, color: 'var(--person-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, lineHeight: '1.4' }}>
                                {e.summary}
                              </span>
                            </div>
                          )
                        })}

                        {/* Klikkbar "+N mer" */}
                        {overflow > 0 && (
                          <div
                            onClick={(ev) => {
                              ev.stopPropagation()
                              setExpandedDayKeys((prev) => { const next = new Set(prev); next.add(dateKey); return next })
                            }}
                            style={{ fontSize: 9, color: '#58a6ff', paddingLeft: 3, lineHeight: '1.4', cursor: 'pointer' }}
                          >
                            +{overflow} til
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </React.Fragment>
            )
          })}
        </div>

        {/* Kalenderfarger-legende */}
        {visibleCals.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 12px', marginTop: 12, padding: '0 14px' }}>
            {visibleCals.map((cal) => (
              <div
                key={cal.id}
                onClick={() => setPersonFilter((prev) => prev === cal.id ? null : cal.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  cursor: 'pointer',
                  opacity: personFilter && personFilter !== cal.id ? 0.4 : 1,
                }}
              >
                <div style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: getCalColor(cal),
                  flexShrink: 0,
                }} />
                <span style={{ fontSize: 12, color: '#e6edf3' }}>{cal.summary}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      </div>
    )}

    {/* LOGG UT/INN NEDERST */}
    {authed !== null && (
      <div style={{ marginTop: 50, textAlign: "center" }}>
        {authed ? (
          <div style={{ display: "grid", gap: 6, justifyItems: "center" }}>
            <button onClick={logout} style={btnSmall}>Logg ut</button>
            <UserMiniBar />
          </div>
        ) : (
          <button onClick={login} style={btnSmall}>Logg inn</button>
        )}
      </div>
    )}
  </div>
)
}
