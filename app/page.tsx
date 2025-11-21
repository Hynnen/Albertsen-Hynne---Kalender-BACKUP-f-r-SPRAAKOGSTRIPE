'use client'

import React, {
  useEffect,
  useMemo,
  useState,
  useRef,
  CSSProperties,
} from 'react'

type Cal = { id: string; summary: string; primary?: boolean; backgroundColor?: string }
type GEvent = any
type SelectedEvent = { event: GEvent; calendarId: string } | null

// -------- HJELPEFUNKSJONER --------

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

function parseGoogleDateOnly(dateStr: string) {
  // "2025-11-20" → lokal midnatt, uten timezone-trøbbel
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d)
}

// -------- STYLING-OBJEKTER --------

const btnSmall: CSSProperties = {
  marginLeft: 8,
  padding: '6px 10px',
  borderRadius: 999,
  border: '1px solid #4b5563',
  background: '#1a1f2b',
  color: '#ffffff',
  cursor: 'pointer',
}

const btnDelete: CSSProperties = {
  background: '#7f1d1d',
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

  const [form, setForm] = useState({
    summary: '',
    date: '',
    endDate: '',
    start: '17:00',
    end: '18:00',
    allDay: true,
    location: '',
    description: '',
  })

  // hvilke kalendere er valgt for NY aktivitet
  const [selectedCalIds, setSelectedCalIds] = useState<string[]>([])

  const weekNumber = useMemo(() => getWeekNumber(now), [now])
  const [showWeekPicker, setShowWeekPicker] = useState(false)
  const [weekInput, setWeekInput] = useState('')
  const [weekDateInput, setWeekDateInput] = useState('')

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

  async function login() {
    const r = await fetch('/api/auth/url')
    const { url } = await r.json()
    window.location.href = url
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    location.reload()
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
      st = new Date(ev.start.date + "T00:00:00")
      en = new Date(ev.end.date + "T00:00:00")
      en.setDate(en.getDate() - 1)
    } else {
      st = new Date(ev.start.dateTime)
      en = new Date(ev.end.dateTime)
    }

    setSelectedCalIds([calendarId])

    setForm({
      summary: ev.summary || "",
      date: toDateInput(st),
      endDate: toDateInput(en),
      start: isAllDay
        ? "00:00"
        : `${String(st.getHours()).padStart(2, "0")}:${String(st.getMinutes()).padStart(2, "0")}`,
      end: isAllDay
        ? "23:59"
        : `${String(en.getHours()).padStart(2, "0")}:${String(en.getMinutes()).padStart(2, "0")}`,
      allDay: isAllDay,
      location: ev.location || "",
      description: ev.description || "",
    })

    setModalOpen(true)
  }


  // ---- CREATE EVENT (NY) ----
    async function createEvent(e: React.FormEvent) {
    e.preventDefault()

    if (!selectedCalIds.length) {
      alert("Velg minst én person")
      return
    }
    if (!form.date) {
      alert("Velg dato")
      return
    }

    const startDay = new Date(form.date + "T00:00:00")
    const endDay = new Date((form.endDate || form.date) + "T00:00:00")

    if (form.allDay) {
      // Google: end-date = dagen etter
      endDay.setDate(endDay.getDate() + 1)
    } else {
      const [sh, sm] = form.start.split(":").map(Number)
      const [eh, em] = form.end.split(":").map(Number)
      startDay.setHours(sh, sm, 0, 0)
      endDay.setHours(eh, em, 0, 0)
    }

    try {
      await Promise.all(
        selectedCalIds.map((cid) =>
          fetch("/api/events/create", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              calendarId: cid,
              summary: form.summary || "Aktivitet",
              description: form.description || "",
              location: form.location || "",
              allDay: form.allDay,
              startISO: isoLocal(startDay),
              endISO: isoLocal(endDay),
            })
          })
        )
      )

      setModalOpen(false)
      refreshWeek()
    } catch (err) {
      console.error("Feil ved createEvent", err)
      alert("Klarte ikke å lagre aktiviteten.")
    }
  }

  // ---- UPDATE EVENT (REDIGER) ----
  async function updateEvent(e: React.FormEvent) {
    e.preventDefault()
    if (!selected) return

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

    let payload: any = {
      calendarId: selected.calendarId,
      eventId: selected.event.id,
      summary: form.summary,
      location: form.location,
      description: form.description,
    }

    if (form.allDay) {
      payload.allDay = true
      payload.startDate = form.date
      payload.endDate = form.endDate || form.date
    } else {
      payload.allDay = false
      payload.startISO = isoLocal(startDay)
      payload.endISO = isoLocal(endDay)
    }

    await fetch('/api/events/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    setModalOpen(false)
    setSelected(null)
    refreshWeek()
  }

  // ---- DELETE EVENT ----
  async function deleteEvent() {
    if (!selected) return
    if (!confirm('Slette avtale?')) return

    await fetch('/api/events/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        calendarId: selected.calendarId,
        eventId: selected.event.id,
      }),
    })

    setSelected(null)
    setModalOpen(false)
    refreshWeek()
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
          display: 'flex',
          gap: 8,
          alignItems: 'center',
          marginBottom: 12,
          flexWrap: 'wrap',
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
          Familie-ukeplan – Uke {weekNumber}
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
          style={btnSmall}
        >
          ← Forrige
        </button>

        <button
          onClick={() =>
            setNow((d) => {
              const n = new Date(d)
              n.setDate(n.getDate() + 7)
              return n
            })
          }
          style={btnSmall}
        >
          Neste →
        </button>

        <button
          onClick={openNewEmptyModal}
          style={btnSmall}
        >
          Ny aktivitet
        </button>

        <button
          onClick={() => setFullView((v) => !v)}
          style={btnSmall}
        >
          {fullView ? 'Skjul fullkalender' : 'Vis kalender samlet'}
        </button>

        <div style={{ marginLeft: 'auto' }}>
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
                background: '#1f6feb',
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
                background: '#1f6feb',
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
        <div style={modalStyle} onClick={() => setModalOpen(false)}>
          <div style={modalBox} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>
              {selected ? 'Rediger aktivitet' : 'Ny aktivitet'}
            </h3>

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
                            background: checked ? '#1f2937' : '#020617',
                            cursor: 'pointer',
                            fontSize: 13,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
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
                      borderRadius: 6,
                      border: '1px solid #30363d',
                      background: '#020617',
                    }}
                  >
                    {cals.find((c) => c.id === selected.calendarId)?.summary ??
                      'Ukjent kalender'}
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
                    setForm((f) => ({ ...f, date: e.target.value }))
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
                    setForm((f) => ({ ...f, endDate: e.target.value }))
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
              <label>
                Hele dagen
                <input
                  type="checkbox"
                  checked={form.allDay}
                  onChange={(e) => {
                    const isAllDay = e.target.checked

                    setForm((f) => {
                      if (!isAllDay) {
                        // Når heldag → timed
                        const [sh, sm] = f.start.split(":").map(Number)
                        const endH = Math.min(sh + 1, 23)

                        return {
                          ...f,
                          allDay: false,
                          endDate: f.date, // 🔥 sørg for at slutt-dato blir samme dag
                          start: f.start || "12:00",
                          end: `${String(endH).padStart(2, "0")}:${String(sm).padStart(2, "0")}`,
                        }
                      }

                      // Timed → heldag
                      return {
                        ...f,
                        allDay: true,
                        start: "00:00",
                        end: "23:59",
                      }
                    })
                  }}
                />

              </label>

              {/* Tid bare hvis ikke heldag */}
              {!form.allDay && (
                <>
                  <label>
                    Start
                    <input
                      type="time"
                      value={form.start}
                      onChange={(e) => {
                        const v = e.target.value;
                        const [h, m] = v.split(":").map(Number);
                        const endH = Math.min(h + 1, 23);

                        setForm((f) => ({
                          ...f,
                          start: v,
                          end: `${String(endH).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
                        }));
                      }}
                      style={inputStyle}
                    />
                  </label>
                  <label>
                    Slutt
                    <input
                      type="time"
                      value={form.end}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, end: e.target.value }))
                      }
                      style={inputStyle}
                    />
                  </label>
                </>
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
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button type="submit" style={btnSmall}>
                  {selected ? 'Lagre endringer' : 'Lagre'}
                </button>

                {selected && (
                  <button
                    type="button"
                    onClick={deleteEvent}
                    style={btnDelete}
                  >
                    Slett
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  style={btnSmall}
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
          {cals.map((cal) => {
            const evs = eventsByCal[cal.id] || []
            const color = cal.backgroundColor || '#3b82f6'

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
                      if (!e.start || !e.end) return false

                      let start: Date
                      let end: Date

                      // 🔵 All-day event (start.date / end.date)
                      if (e.start.date && e.end.date) {
                        start = parseGoogleDateOnly(e.start.date)
                        end = parseGoogleDateOnly(e.end.date)

                        const diff = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)

                        if (diff === 1) {
                          // Google all-day standard (slutt = dagen etter)
                          end.setDate(end.getDate() - 1)
                        } else if (diff === 0) {
                          // All-day bare denne dagen → behold begge
                          // Ikke trekk 1 dag!
                        } else {
                          // Rare tilfeller → behold som Google gir
                          // (multidager: f.eks start 22, end 25)
                          end.setDate(end.getDate() - 1)
                        }
                      }
                      // 🔵 Event med klokkeslett (start.dateTime / end.dateTime)
                      else if (e.start.dateTime && e.end.dateTime) {
                        start = new Date(e.start.dateTime)
                        end = new Date(e.end.dateTime)
                      } else {
                        return false
                      }

                      // Sjekk om valgt dag (d) ligger INNE i intervallet
                      return d >= start && d <= end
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
                                border: '1px solid #30363d',
                                borderRadius: 6,
                                padding: '4px 6px',
                                background: '#1f6feb',
                                color: '#ffffff',
                                cursor: 'pointer',
                              }}
                            >
                              <div
                                style={{
                                  fontWeight: 600,
                                  fontSize: 12,
                                }}
                              >
                                {e.summary}
                              </div>
                              <div style={{ fontSize: 11 }}>
                                {e.start.dateTime
                                  ? fmtTime(new Date(e.start.dateTime))
                                  : ''}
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
                    background: '#111827',
                  }}
                >
                  Uke: {weekNumber}
                </th>
                {cals.map((cal) => (
                  <th
                    key={cal.id}
                    style={{
                      border: '1px solid #4b5563',
                      padding: '6px 8px',
                      textAlign: 'center',
                      background: '#111827',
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
                      background: '#020617',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {d.toLocaleDateString('no-NO', {
                      weekday: 'long',
                      day: '2-digit',
                      month: 'short',
                    })}
                  </td>

                  {cals.map((cal) => {
                    const evs = eventsByCal[cal.id] || []

                    const dayEvents = evs.filter((e: any) => {
                      if (!e.start || !e.end) return false

                      let start: Date
                      let end: Date

                      if (e.start.date && e.end.date) {
                        start = parseGoogleDateOnly(e.start.date)
                        end = parseGoogleDateOnly(e.end.date)

                        const diff = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)

                        if (diff === 1) {
                          // Google all-day standard (slutt = dagen etter)
                          end.setDate(end.getDate() - 1)
                        } else if (diff === 0) {
                          // All-day bare denne dagen → behold begge
                          // Ikke trekk 1 dag!
                        } else {
                          // Rare tilfeller → behold som Google gir
                          // (multidager: f.eks start 22, end 25)
                          end.setDate(end.getDate() - 1)
                        }
                      }else if (e.start.dateTime && e.end.dateTime) {
                        start = new Date(e.start.dateTime)
                        end = new Date(e.end.dateTime)
                      } else {
                        return false
                      }

                      return d >= start && d <= end
                    })

                    return (
                      <td
                        key={cal.id + d.toDateString()}
                        onClick={() => openNewModalForDate(cal.id, d)}
                        style={{
                          border: '1px solid #4b5563',
                          padding: '10px 6px 16px 6px',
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
                              marginBottom: 4,
                              padding: '2px 4px',
                              borderRadius: 4,
                              border: '1px solid #30363d',
                              background: '#1f2937',
                              color: '#f9fafb',
                              fontSize: 12,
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
    </div>
  )
}
