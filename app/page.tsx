'use client'

import React, {
  useEffect,
  useMemo,
  useState,
  useRef,
  CSSProperties,
} from 'react'

const iconStyle: CSSProperties = {
  width: 20,
  height: 20,
  color: "var(--icon-default)",
  transition: "0.2s",
};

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
    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes scaleIn {
      from { opacity: 0; transform: scale(0.92); }
      to { opacity: 1; transform: scale(1); }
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

const IconPerson = (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth="2"
    stroke="currentColor"
    style={{ width: 22, height: 22 }}
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M15.75 7.5a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z"
    />
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M4.5 20.25a8.25 8.25 0 0115 0"
    />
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



type Cal = { id: string; summary: string; primary?: boolean; backgroundColor?: string }
type GEvent = any
type SelectedEvent = { event: GEvent; calendarId: string } | null
const HOURS = Array.from({ length: 24 }, (_, i) =>
  String(i).padStart(2, '0')
)

const MINUTES = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55']


// -------- HJELPEFUNKSJONER --------
function parseGoogleDateOnly(dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function roundTimeTo5(value: string) {
  if (!value) return value
  const [hStr, mStr] = value.split(':')
  let h = parseInt(hStr, 10)
  let m = parseInt(mStr, 10)

  if (Number.isNaN(h) || Number.isNaN(m)) return value

  const rounded = Math.round(m / 5) * 5

  if (rounded === 60) {
    h = (h + 1) % 24
    m = 0
  } else {
    m = rounded
  }

  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}


// 🆕 Felles helper: regn ut [start, end) for et event
function getEventRange(e: any): { start: Date; end: Date } | null {
  if (!e.start || !e.end) return null

  let start: Date
  let end: Date

  // All-day event
  if (e.start.date && e.end.date) {
    start = parseGoogleDateOnly(e.start.date)
    end = parseGoogleDateOnly(e.end.date)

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

// -------- KOMPONENT --------

export default function Page() {
  const [authed, setAuthed] = useState<boolean | null>(null)
  const [cals, setCals] = useState<Cal[]>([])
  const [eventsByCal, setEventsByCal] = useState<Record<string, GEvent[]>>({})
  const [now, setNow] = useState(new Date())
  const [modalOpen, setModalOpen] = useState(false)
  const [selected, setSelected] = useState<SelectedEvent>(null)
  const [modalBusy, setModalBusy] = useState(false)
  const [bubbleMode, setBubbleMode] = useState(true); // true = bobler, false = stripe
  const [editScope, setEditScope] = useState<'single' | 'series'>('single')
    // Filter / valgt person
  const [personFilter, setPersonFilter] = useState<string | null>(null)
  const [personMenuOpen, setPersonMenuOpen] = useState(false)
  const selectedCal = selected
  ? cals.find((c) => c.id === selected.calendarId) ?? null
  : null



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
  const multiDay = form.date && form.endDate && form.date !== form.endDate
  const [fullView, setFullView] = useState(false)

  const touchStartX = useRef(0)
  const touchEndX = useRef(0)

  // ---- AUTOREFRESH HVER 15. MIN ----
  useEffect(() => {
    const id = setInterval(() => {
      // bare trigge ny henting for aktiv uke
      setNow((d) => new Date(d))
    }, 15 * 60 * 1000)
    return () => clearInterval(id)
  }, [])

  // ---- LAST KALENDERE ----
  useEffect(() => {
    const load = async () => {
      const r = await fetch('/api/calendars')
      if (r.ok) {
        let data = (await r.json()) as Cal[]

        const ønsket = ['Fillip', 'Martine', 'Emmelin', 'Frida', 'Alex', 'Diverse']
        data = data.filter((c) => ønsket.includes(c.summary))
        data.sort((a, b) => ønsket.indexOf(a.summary) - ønsket.indexOf(b.summary))

        setCals(data)
        setAuthed(true)
      } else {
        setAuthed(false)
      }
    }
    load()
  }, [])

  // ---- LAST EVENTS FOR AKTIV UKE ----
  async function loadEventsForCurrentWeek(current: Date, calendars: Cal[]) {
    const s = startOfWeek(current)
    const e = new Date(s)
    e.setDate(s.getDate() + 7)

    const items = await Promise.all(
      calendars.map(async (cal) => {
        const params = new URLSearchParams({
          timeMin: s.toISOString(),
          timeMax: e.toISOString(),
          calendarId: cal.id,
        })
        const r = await fetch('/api/events/list?' + params.toString())
        const data = r.ok ? await r.json() : []
        return [cal.id, data] as [string, GEvent[]]
      })
    )

    const map: Record<string, GEvent[]> = {}
    items.forEach(([id, ev]) => (map[id] = ev))
    setEventsByCal(map)
  }

  useEffect(() => {
    if (!authed || !cals.length) return
    loadEventsForCurrentWeek(now, cals)
  }, [authed, now, cals])

  function refreshWeek() {
    if (!cals.length) return
    loadEventsForCurrentWeek(now, cals)
  }

  const weekDays = useMemo(() => {
    const s = startOfWeek(now)
    return [...Array(7)].map((_, i) => new Date(s.getFullYear(), s.getMonth(), s.getDate() + i))
  }, [now])

    // Hvilke kalendere skal vises (alle eller filtrert på én person)
  const visibleCals = personFilter
    ? cals.filter((c) => c.id === personFilter)
    : cals

  async function login() {
    const r = await fetch('/api/auth/url')
    const { url } = await r.json()
    window.location.href = url
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    location.reload()
  }

  function getCalColor(name: string) {
    const key = name.toLowerCase();
    return `var(--person-${key})`;
  }

  function getCalTextColor() {
    return `var(--person-text)`;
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
      start: '00:00',
      end: '23:59',
      allDay: true,
      location: '',
      description: '',
      repeat: '',
      repeatUntil: '',
    })


    setModalOpen(true)
  }

  // ---- VELG EKSISTERENDE EVENT (REDIGER) ----
    function onSelectEvent(calendarId: string, ev: GEvent) {
      setSelected({ event: ev, calendarId })

      const isAllDay = !!ev.start?.date && !!ev.end?.date

      let st: Date
      let en: Date

      if (isAllDay) {
        // All-day: Google bruker end.date = dagen ETTER
        st = new Date(ev.start.date + 'T00:00:00')
        en = new Date(ev.end.date + 'T00:00:00')
        en.setDate(en.getDate() - 1)
      } else {
        st = new Date(ev.start.dateTime)
        en = new Date(ev.end.dateTime)
      }

      // --- LES RRULE (gjentakelse) ---
      let repeat: '' | 'weekly' | 'biweekly' | 'monthly' = ''
      let repeatUntil = ''

      if (ev.recurrence && Array.isArray(ev.recurrence)) {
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
            // 20251231T235959Z eller 20251231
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
          ? '00:00'
          : `${String(st.getHours()).padStart(2, '0')}:${String(
              st.getMinutes()
            ).padStart(2, '0')}`,
        end: isAllDay
          ? '23:59'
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

      if (!selectedCalIds.length) {
        alert('Velg minst én person')
        return
      }
      if (!form.date) {
        alert('Velg dato')
        return
      }

      // Hvis gjentakelse valgt → krev sluttdato
      if (form.repeat && !form.repeatUntil) {
        alert('Velg sluttdato for gjentakende aktivitet')
        return
      }

      const startDay = new Date(form.date + 'T00:00:00')
      const endDay = new Date((form.endDate || form.date) + 'T00:00:00')

      if (form.allDay) {
        // Google: end-date = dagen etter siste dag
        endDay.setDate(endDay.getDate() + 1)
      } else {
        const [sh, sm] = form.start.split(':').map(Number)
        const [eh, em] = form.end.split(':').map(Number)
        startDay.setHours(sh, sm, 0, 0)
        endDay.setHours(eh, em, 0, 0)
      }

      try {
        await Promise.all(
          selectedCalIds.map((cid) =>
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

        setModalOpen(false)
        refreshWeek()
      } catch (err) {
        console.error('Feil ved createEvent', err)
        alert('Klarte ikke å lagre aktiviteten.')
      }
    }

    // ---- UPDATE EVENT (REDIGER) ----
  async function updateEvent(e: React.FormEvent) {
    e.preventDefault()
    if (!selected) return

    // Dersom vi redigerer serien, og det er gjentakelse, krev sluttdato
    if (editScope === 'series' && form.repeat && !form.repeatUntil) {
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

    const scope: 'single' | 'series' =
      selected.event.recurringEventId || selected.event.recurrence
        ? editScope
        : 'single'

    const payload: any = {
      calendarId: selected.calendarId,
      eventId: selected.event.id,
      masterId: selected.event.recurringEventId || selected.event.id,
      summary: form.summary,
      location: form.location,
      description: form.description,
      allDay: form.allDay,
      startISO: isoLocal(startDay),
      endISO: isoLocal(endDay),
      scope,
    }

    if (scope === 'series') {
      payload.repeat = form.repeat || ''
      payload.repeatUntil = form.repeatUntil || ''
    }

    setModalBusy(true)
    try {
      await fetch('/api/events/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      setModalOpen(false)
      setSelected(null)
      refreshWeek()
    } finally {
      setModalBusy(false)
    }
  }


  // ---- DELETE EVENT ----
  async function deleteEvent(scope: 'single' | 'series' = 'single') {
    if (!selected) return
    if (modalBusy) return
    const isRecurring = !!selected.event.recurringEventId

    const targetEventId =
      scope === 'series' && isRecurring
        ? selected.event.recurringEventId
        : selected.event.id

    const ok = window.confirm(
      scope === 'series'
        ? 'Slette hele serien? Dette kan ikke angres.'
        : 'Slette denne avtalen?'
    )
    if (!ok) return

    setModalBusy(true)
    try {
      await fetch('/api/events/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          calendarId: selected.calendarId,
          eventId: targetEventId,
        }),
      })

      setSelected(null)
      setModalOpen(false)
      refreshWeek()
    } catch (err) {
      console.error('Feil ved deleteEvent', err)
      alert('Klarte ikke å slette avtalen.')
    } finally {
      setModalBusy(false)
    }
  }

  // ---- MODAL STYLES ----
  const modalStyle: CSSProperties = {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0,0,0,0.7)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    padding: 20,
  }

  const modalBox: CSSProperties = {
    background: '#0d1117',
    border: '1px solid #30363d',
    padding: 20,
    borderRadius: 12,
    width: '100%',
    maxWidth: 380,
    color: '#fff',
  }

  // -------- RENDER --------

  return (
    <div
      style={{
        fontFamily: 'system-ui',
        background: '#010409',
        color: '#e6edf3',
        minHeight: '100vh',
        padding: 12,
        maxWidth: 1400,
        margin: '0 auto',
      }}
      // swipe deaktivert, men koden ligger her hvis du vil aktivere senere
      onTouchStart={() => {}}
      onTouchEnd={() => {}}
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
          Albertsen Hynne | Uke {weekNumber}
        </h1>

        <button
          onClick={() => setNow(new Date())}
          style={btnSmall}
        >
          I dag
        </button>

        <button
          onClick={() =>
            setNow((d) => {
              const n = new Date(d)
              n.setDate(n.getDate() - 7)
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
              n.setDate(n.getDate() + 7)
              return n
            })
          }
          style={btnIcon}
        >
          {IconRight}
        </button>

        <button onClick={openNewEmptyModal} style={btnIcon}>
          {IconPlus}
        </button>

        <button
          onClick={() => setFullView((v) => !v)}
          style={btnIcon}
        >
          {fullView ? IconCalendarFull : IconCalendarWeek}

        </button>
          <button
          type="button"
          onClick={() => setBubbleMode((v) => !v)}
          style={btnIcon}
        >
          {bubbleMode ? IconBubble : IconStripe}
        </button>

        {/* PERSON-FILTER */}
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            onClick={() => setPersonMenuOpen((v) => !v)}
            style={{
              ...btnIcon,
              border:
                personFilter !== null
                  ? '2px solid #86efac' // litt highlight når filtrert
                  : '1px solid #4b5563',
            }}
          >
            {IconPerson}
          </button>

          {personMenuOpen && (
            <div
              style={{
                position: 'absolute',
                top: '110%',
                right: 0,
                background: '#020617',
                border: '1px solid #30363d',
                borderRadius: 10,
                padding: 6,
                minWidth: 140,
                boxShadow: '0 12px 30px rgba(0,0,0,0.55)',
                zIndex: 1000,
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setPersonFilter(null)
                  setPersonMenuOpen(false)
                }}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '6px 8px',
                  borderRadius: 6,
                  border: 'none',
                  background: personFilter === null ? '#1f2937' : 'transparent',
                  color: '#e5e7eb',
                  cursor: 'pointer',
                  fontSize: 14,
                }}
              >
                👨‍👩‍👧‍👦 Alle
              </button>

              {cals.map((cal) => (
                <button
                  key={cal.id}
                  type="button"
                  onClick={() => {
                    setPersonFilter(cal.id)
                    setFullView(false) // 🔥 sørg for at vi går til personvisning
                    setPersonMenuOpen(false)
                  }}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '6px 8px',
                    borderRadius: 6,
                    border: 'none',
                    background:
                      personFilter === cal.id ? '#1f2937' : 'transparent',
                    color: '#e5e7eb',
                    cursor: 'pointer',
                    fontSize: 14,
                  }}
                >
                  {cal.summary}
                </button>
              ))}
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
            <h3 style={{ margin: 0, marginBottom: 14, fontSize: 18 }}>
              Gå til uke
            </h3>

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

            <div
              style={{
                textAlign: 'center',
                margin: '10px 0',
                opacity: 0.65,
              }}
            >
              eller velg dato
            </div>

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
                background: '#52b375',
                color: '#fff',
                border: '1px solid #3b82f6',
                borderRadius: 8,
                marginTop: 16,
                cursor: 'pointer',
              }}
              onClick={() => {
                if (!weekDateInput) return
                const d = new Date(weekDateInput)
                if (!isNaN(d.getTime())) setNow(d)
                setShowWeekPicker(false)
                setWeekDateInput('')
              }}
            >
              Bruk dato
            </button>

            <button
              style={{
                width: '100%',
                padding: '8px 0',
                background: '#1a1f2b',
                color: '#ffffff',
                borderRadius: 8,
                border: '1px solid #4b5563',
                marginTop: 16,
                cursor: 'pointer',
              }}
              onClick={() => setShowWeekPicker(false)}
            >
              Avbryt
            </button>
          </div>
        </>
      )}

      {/* NY / REDIGER MODAL */}
      {modalOpen && (
        <div style={modalBackdrop}>
          <div style={modalBoxAnimated} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>
              {selected ? 'Rediger aktivitet' : 'Ny aktivitet'}
            </h3>
            {selected && (selected.event.recurringEventId || selected.event.recurrence) && (
              <div style={{ marginBottom: 8, fontSize: 13 }}>
                <div style={{ marginBottom: 4 }}>Gjelder endringen</div>
                <label style={{ marginRight: 12 }}>
                  <input
                    type="radio"
                    name="editScope"
                    checked={editScope === 'single'}
                    onChange={() => setEditScope('single')}
                  />{' '}
                  Kun denne dagen
                </label>
                <label>
                  <input
                    type="radio"
                    name="editScope"
                    checked={editScope === 'series'}
                    onChange={() => setEditScope('series')}
                  />{' '}
                  Hele serien
                </label>
              </div>
            )}

            <form
              onSubmit={selected ? updateEvent : createEvent}
              style={{ display: 'grid', gap: 10 }}
            >
              {/* Kalender / Person */}
              {!selected ? (
                <div>
                  <div style={{ marginBottom: 4 }}>Kalender / Person</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {cals.map((c) => {
                      const checked = selectedCalIds?.includes(c.id)
                      return (
                        <label
                          key={c.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '4px 8px',
                            borderRadius: 999,
                            border: '1px solid #30363d',
                            background: checked ? getCalColor(c.summary) : '#020617',
                            color: 'var(--person-text)',
                            cursor: 'pointer',
                            fontSize: 13,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            style={{ accentColor: '#52b375' }}
                            onChange={() => {
                              setSelectedCalIds((prev) =>
                                prev.includes(c.id)
                                  ? prev.filter((id) => id !== c.id)
                                  : [...prev, c.id]
                              )
                            }}
                          />
                          {c.summary}
                        </label>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <div style={{ marginBottom: 8 }}>
                  <div style={{ marginBottom: 4 }}>Kalender / Person</div>
                  <div
                    style={{
                      padding: '4px 8px',
                      borderRadius: 999,
                      border: '1px solid #30363d',
                      background: selectedCal ? getCalColor(selectedCal.summary) : '#020617',
                      color: 'var(--person-text)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      //gap: 6,
                    }}
                  >
                    {/* <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 999,
                        background: selectedCal ? getCalColor(selectedCal.summary) : '#4b5563',
                      }}
                    /> */}
                    {selectedCal?.summary ?? 'Ukjent kalender'}
                  </div>
                </div>
              )}
              {/* Dato + Sluttdato */}
              <label>
                Dato
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      date: e.target.value,
                      allDay: f.endDate && e.target.value !== f.endDate ? true : f.allDay,
                    }))
                  }
                  required
                  style={inputStyle}
                />
              </label>

              <label>
                Sluttdato
                <input
                  type="date"
                  value={form.endDate}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      endDate: e.target.value,
                      allDay: f.date && e.target.value !== f.date ? true : f.allDay,
                    }))
                  }
                  style={inputStyle}
                />
              </label>

              {/* Beskrivelse */}
              <label>
                Beskrivelse
                <textarea
                  value={form.summary}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, summary: e.target.value }))
                  }
                  placeholder="Hva skjer?"
                  style={{ ...inputStyle, minHeight: 60 }}
                />
              </label>

              {/* Hele dagen */}
              {/* Hele dagen — skjules hvis flerdagers */}
              {!multiDay && (
                <label>
                  Hele dagen
                  <input
                    type="checkbox"
                    checked={form.allDay}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, allDay: e.target.checked }))
                    }
                    style={{ marginLeft: 8, accentColor: '#52b375' }}
                  />
                </label>
              )}
              {/* Tid bare hvis ikke heldag */}
              {!form.allDay && !multiDay && (
              <>
                {/* Start-tid */}
                <label>
                  Start
                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <select
                      value={form.start.split(':')[0]}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          start: `${e.target.value}:${f.start.split(':')[1] || '00'}`,
                        }))
                      }
                      style={{ ...inputStyle, width: '50%' }}
                    >
                      {HOURS.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>

                    <select
                      value={form.start.split(':')[1] || '00'}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          start: `${f.start.split(':')[0] || '00'}:${e.target.value}`,
                        }))
                      }
                      style={{ ...inputStyle, width: '50%' }}
                    >
                      {MINUTES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>

                {/* Slutt-tid */}
                <label>
                  Slutt
                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <select
                      value={form.end.split(':')[0]}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          end: `${e.target.value}:${f.end.split(':')[1] || '00'}`,
                        }))
                      }
                      style={{ ...inputStyle, width: '50%' }}
                    >
                      {HOURS.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>

                    <select
                      value={form.end.split(':')[1] || '00'}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          end: `${f.end.split(':')[0] || '00'}:${e.target.value}`,
                        }))
                      }
                      style={{ ...inputStyle, width: '50%' }}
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
              {/* Gjenta / Repeat */}
                <label>
                  Gjenta
                  <select
                    value={form.repeat || ''}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        repeat: e.target.value as '' | 'weekly' | 'biweekly' | 'monthly',
                        // hvis man velger "Ingen", nullstill repeatUntil
                        repeatUntil: e.target.value ? f.repeatUntil : '',
                      }))
                    }
                    style={inputStyle}
                  >
                    <option value="">Ingen</option>
                    <option value="weekly">Hver uke</option>
                    <option value="biweekly">Hver 14. dag</option>
                    <option value="monthly">Hver måned</option>
                  </select>
                </label>

                {form.repeat && (
                  <label>
                    Sluttdato for gjentakelse
                    <input
                      type="date"
                      value={form.repeatUntil || ''}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, repeatUntil: e.target.value }))
                      }
                      style={inputStyle}
                      required
                    />
                    <div style={{ fontSize: 12, opacity: 0.7, marginTop: 4 }}>
                      Serien stopper etter denne datoen.
                    </div>
                  </label>
                )}

              {/* Sted (valgfritt) */}
              <label>
                Sted
                <input
                  value={form.location}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, location: e.target.value }))
                  }
                  style={inputStyle}
                />
              </label>
              {/* Knapper */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                <button
                  type="submit"
                  style={{
                    ...btnSmall,
                    opacity: modalBusy ? 0.6 : 1,
                    pointerEvents: modalBusy ? 'none' : 'auto',
                  }}
                  disabled={modalBusy}
                >
                  {modalBusy
                    ? (selected ? 'Lagrer...' : 'Lagrer...')
                    : (selected ? 'Lagre endringer' : 'Lagre')}
                </button>

                {/* Slett-knapper */}
                {selected && !selected.event.recurringEventId && (
                  <button
                    type="button"
                    onClick={() => deleteEvent('single')}
                    style={{
                      ...btnDelete,
                      opacity: modalBusy ? 0.6 : 1,
                      pointerEvents: modalBusy ? 'none' : 'auto',
                    }}
                    disabled={modalBusy}
                  >
                    Slett
                  </button>
                )}

                {selected && selected.event.recurringEventId && (
                  <>
                    <button
                      type="button"
                      onClick={() => deleteEvent('single')}
                      style={{
                        ...btnSmall,
                        opacity: modalBusy ? 0.6 : 1,
                        pointerEvents: modalBusy ? 'none' : 'auto',
                      }}
                      disabled={modalBusy}
                    >
                      Slett dagen
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteEvent('series')}
                      style={{
                        ...btnDelete,
                        opacity: modalBusy ? 0.6 : 1,
                        pointerEvents: modalBusy ? 'none' : 'auto',
                      }}
                      disabled={modalBusy}
                    >
                      Slett serien
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => !modalBusy && setModalOpen(false)}
                  style={{
                    ...btnSmall,
                    opacity: modalBusy ? 0.6 : 1,
                    pointerEvents: modalBusy ? 'none' : 'auto',
                  }}
                  disabled={modalBusy}
                >
                  Avbryt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PERSON-VISNING */}
      {authed && !fullView && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {visibleCals.map((cal) => {
            const evs = eventsByCal[cal.id] || []
            const color = getCalColor(cal.summary)
            const textColor = getCalTextColor()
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
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 16,
                  }}
                >
                  <div
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 999,
                      background: color,
                      color: textColor,
                    }}
                  />
                  {cal.summary}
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

                      const dayStart = new Date(
                        d.getFullYear(),
                        d.getMonth(),
                        d.getDate()
                      )
                      const dayEnd = new Date(dayStart)
                      dayEnd.setDate(dayEnd.getDate() + 1)

                      // Event vises hvis det overlapper dagen [dayStart, dayEnd)
                      return range.start < dayEnd && range.end > dayStart
                    })

                    return (
                      <div
                        key={key}
                        onClick={() => openNewModalForDate(cal.id, d)}
                        style={{
                          border: today
                            ? `2px solid ${color}`
                            : '1px solid #30363d',
                          borderRadius: 8,
                          padding: 6,
                          minHeight: 150,
                          paddingBottom: 12,
                          background: today ? '#161b22' : '#0d1117',
                          cursor: 'pointer',
                        }}
                      >
                        <div
                          style={{
                            fontWeight: 700,
                            marginBottom: 4,
                            fontSize: 13,
                          }}
                        >
                          {d.toLocaleDateString('no-NO', {
                            weekday: 'short',
                            day: '2-digit',
                            month: 'short',
                          })}
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 4,
                          }}
                        >
                          {dayEvents.map((e: any) => (
                            <div
                              key={e.id}
                              onClick={(ev) => {
                                ev.stopPropagation()
                                onSelectEvent(cal.id, e)
                              }}
                              style={{
                                //border: '1px solid #30363d',
                                borderRadius: 6,
                                padding: '4px 6px',
                                //background: '#1f6feb',
                                color: '#ffffff',
                                cursor: 'pointer',
                              }}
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
                                        // Boble: fylt sirkel i personfarge
                                        background: getCalColor(cal.summary),
                                        color: 'var(--person-text)',
                                        border: '1px solid transparent',
                                      }
                                    : {
                                        // Stripe: mørk bakgrunn, farget venstrekant
                                        background: '#0d1117',
                                        color: 'var(--person-text)',
                                        border: '1px solid #30363d',
                                        borderLeft: `3px solid ${getCalColor(cal.summary)}`,
                                      }),
                                }}
                              >
                                {e.summary}
                                <div style={{ fontSize: 11 }}>
                                {e.start.dateTime
                                  ? fmtTime(new Date(e.start.dateTime))
                                  : ''}
                              </div>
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
        </div>
      )}


      {/* FULLKALENDER */}
      {authed && fullView && (
        <div
          style={{
            marginTop: 8,
            overflowX: 'auto',
          }}
        >
          <table
            style={{
              borderCollapse: 'collapse',
              width: '100%',
              minWidth: 600,
              fontSize: 14,
            }}
          >
            <thead>
              <tr>
                <th
                  style={{
                    border: '1px solid #4b5563',
                    padding: '6px 8px',
                    textAlign: 'left',
                    background: '#17211d',
                  }}
                >
                  Uke: {weekNumber}
                </th>
                  {visibleCals.map((cal) => (
                  <th
                    key={cal.id}
                    style={{
                      border: '1px solid #4b5563',
                      padding: '6px 8px',
                      textAlign: 'center',
                      background: '#17211d',
                    }}
                  >
                    {cal.summary}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weekDays.map((d) => (
                <tr key={d.toDateString()}>
                  <td
                    style={{
                      border: '1px solid #4b5563',
                      padding: '6px 8px',
                      background: '#17211d',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {d.toLocaleDateString('no-NO', {
                      weekday: 'long',
                      day: '2-digit',
                      month: 'short',
                    })}
                  </td>

                  {visibleCals.map((cal) => {
                    const evs = eventsByCal[cal.id] || []
                    //const color = getCalColor(cal.summary)

                    const dayEvents = evs.filter((e: any) => {
                      const range = getEventRange(e)
                      if (!range) return false

                      const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate())
                      const dayEnd = new Date(dayStart)
                      dayEnd.setDate(dayEnd.getDate() + 1)

                      return range.start < dayEnd && range.end > dayStart
                    })

                    return (
                      <td
                        key={cal.id + d.toDateString()}
                        onClick={() => openNewModalForDate(cal.id, d)}
                        style={{
                          border: '1px solid #4b5563',
                          padding: '10px 6px 30px 6px',
                          minHeight: 120,
                          minWidth: 80,
                          cursor: 'pointer',
                          verticalAlign: 'top',
                        }}
                      >
                        {dayEvents.map((e: any) => (
                          <div
                            key={e.id}
                            onClick={(ev) => {
                              ev.stopPropagation()
                              onSelectEvent(cal.id, e)
                            }}
                            style={{
                              marginBottom: 6,
                              padding: '4px 6px',
                              borderRadius: 6,
                              cursor: 'pointer',
                              fontSize: 12,
                              ...(bubbleMode
                                ? {
                                    background: getCalColor(cal.summary),
                                    color: 'var(--person-text)',
                                  }
                                : {
                                    background: '#0d1117',
                                    color: 'var(--person-text)',
                                    border: '1px solid #30363d',
                                    borderLeft: `3px solid ${getCalColor(cal.summary)}`,
                                  }),
                            }}
                          >
                            <div style={{ fontWeight: 600 }}>
                              {e.summary}
                            </div>
                            <div style={{ fontSize: 11 }}>
                              {e.start.dateTime
                                ? fmtTime(new Date(e.start.dateTime))
                                : ''}
                            </div>
                          </div>
                        ))}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {/* LOGG UT/INN NEDERST */}
      <div style={{ marginTop: 50, textAlign: 'center' }}>
        {authed ? (
          <button onClick={logout} style={btnSmall}>
            Logg ut
          </button>
        ) : (
          <button onClick={login} style={btnSmall}>
            Logg inn
          </button>
        )}
      </div>
    </div>
  )
}
