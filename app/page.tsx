'use client'
import React, { useEffect, useMemo, useState } from 'react'

type Cal = { id: string; summary: string; primary?: boolean; backgroundColor?: string }
type GEvent = any
type SelectedEvent = { event: GEvent; calendarId: string } | null

function startOfWeek(d: Date) {
  const n = new Date(d)
  const dow = (n.getDay() + 6) % 7 // Monday = 0
  n.setHours(0, 0, 0, 0)
  n.setDate(n.getDate() - dow)
  return n
}

function isoLocal(d: Date) {
  const tzOffsetMin = d.getTimezoneOffset()
  const sign = tzOffsetMin <= 0 ? '+' : '-'
  const abs = Math.abs(tzOffsetMin)
  const hh = String(Math.floor(abs / 60)).padStart(2, '0')
  const mm = String(abs % 60).padStart(2, '0')
  const yyyy = d.getFullYear()
  const MM = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh2 = String(d.getHours()).padStart(2, '0')
  const mm2 = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  return `${yyyy}-${MM}-${dd}T${hh2}:${mm2}:${ss}${sign}${hh}:${mm}`
}

function fmtTime(d: Date) {
  return d.toLocaleTimeString('no-NO', { hour: '2-digit', minute: '2-digit' })
}

function toDateInput(d: Date) {
  return d.toISOString().slice(0, 10)
}

export default function Page() {
  const [authed, setAuthed] = useState<boolean | null>(null)
  const [cals, setCals] = useState<Cal[]>([])
  const [eventsByCal, setEventsByCal] = useState<Record<string, GEvent[]>>({})
  const [now, setNow] = useState(new Date())
  const [selected, setSelected] = useState<SelectedEvent>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [formCalId, setFormCalId] = useState('')

  const [form, setForm] = useState({
  summary: '',
  date: '',
  start: '08:00',   
  end: '09:00',
  allDay: true,      
  location: '',
  description: '',
})

  // Auto-refresh after 15 minutes of no activity
  useEffect(() => {
    let lastActivity = Date.now()

    const resetActivity = () => {
      lastActivity = Date.now()
    }

    window.addEventListener('mousemove', resetActivity)
    window.addEventListener('keydown', resetActivity)
    window.addEventListener('touchstart', resetActivity)

    const interval = setInterval(() => {
      const now = Date.now()
      const diff = now - lastActivity

      // 15 minutes = 900,000 ms
      if (diff > 900000) {
        window.location.reload()
      }
    }, 60000) // check every minute

    return () => {
      window.removeEventListener('mousemove', resetActivity)
      window.removeEventListener('keydown', resetActivity)
      window.removeEventListener('touchstart', resetActivity)
      clearInterval(interval)
    }
  }, [])

  // Load calendars
  useEffect(() => {
    const load = async () => {
      const r = await fetch('/api/calendars')
      if (r.ok) {
        let data = (await r.json()) as Cal[]

        const ønsket = ['Emmelin', 'Martine', 'Fillip', 'Frida', 'Alex', 'Diverse']

        data = data.filter((c) => ønsket.includes(c.summary))

        data.sort(
          (a, b) => ønsket.indexOf(a.summary) - ønsket.indexOf(b.summary)
        )

        setCals(data)
        setAuthed(true)
        if (data[0]) setFormCalId(data[0].id)
      } else {
        setAuthed(false)
      }
    }
    load()
  }, [])

  // Load events
  useEffect(() => {
    if (!authed || !cals.length) return

    const s = startOfWeek(now)
    const e = new Date(s)
    e.setDate(s.getDate() + 7)

    const load = async () => {
      const items = await Promise.all(
        cals.map(async (cal) => {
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

    load()
  }, [authed, now, cals])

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

  function refreshWeek() {
    setNow(new Date(now)) // retrigger load
  }

  // Create event
  async function createEvent(e: React.FormEvent) {
    e.preventDefault()

    if (!form.date) {
      alert('Velg dato')
      return
    }
    if (!formCalId) {
      alert('Velg person/kalender')
      return
    }

    const d = new Date(form.date + 'T00:00:00')
    const start = new Date(d)
    const end = new Date(d)

    if (!form.allDay) {
      const [h1, m1] = form.start.split(':').map(Number)
      const [h2, m2] = form.end.split(':').map(Number)
      start.setHours(h1, m1, 0, 0)
      end.setHours(h2, m2, 0, 0)
    }

    const payload = {
      calendarId: formCalId,
      summary: form.summary,
      description: form.description,
      location: form.location,
      startISO: form.allDay ? form.date + 'T00:00:00' : isoLocal(start),
      endISO: form.allDay
        ? form.date + 'T23:59:00'
        : isoLocal(end),
      allDay: form.allDay,
    }

    await fetch('/api/events/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    setModalOpen(false)
    refreshWeek()
  }

  // Select event (edit mode)
  function onSelectEvent(calendarId: string, ev: GEvent) {
    setSelected({ event: ev, calendarId })
    const st = ev.start.dateTime ? new Date(ev.start.dateTime) : new Date(ev.start.date + 'T00:00')
    const en = ev.end.dateTime ? new Date(ev.end.dateTime) : new Date(ev.end.date + 'T00:00')

    setForm({
      summary: ev.summary || '',
      date: toDateInput(st),
      start: ev.start.dateTime ? `${String(st.getHours()).padStart(2, '0')}:${String(st.getMinutes()).padStart(2, '0')}` : '00:00',
      end: ev.end.dateTime ? `${String(en.getHours()).padStart(2, '0')}:${String(en.getMinutes()).padStart(2, '0')}` : '23:59',
      allDay: !!ev.start.date,
      location: ev.location || '',
      description: ev.description || '',
    })
    setModalOpen(true)
  }

  // Update event
  async function updateEvent(e: React.FormEvent) {
    e.preventDefault()
    if (!selected) return

    const d = new Date(form.date + 'T00:00:00')
    const start = new Date(d)
    const end = new Date(d)

    if (!form.allDay) {
      const [h1, m1] = form.start.split(':').map(Number)
      const [h2, m2] = form.end.split(':').map(Number)
      start.setHours(h1, m1, 0, 0)
      end.setHours(h2, m2, 0, 0)
    }

    const payload = {
      calendarId: selected.calendarId,
      eventId: selected.event.id,
      summary: form.summary,
      location: form.location,
      description: form.description,
      startISO: form.allDay ? form.date + 'T00:00:00' : isoLocal(start),
      endISO: form.allDay ? form.date + 'T23:59:00' : isoLocal(end),
      allDay: form.allDay,
    }

    await fetch('/api/events/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    setSelected(null)
    setModalOpen(false)
    refreshWeek()
  }

  // Dark mode container
  const containerStyle: React.CSSProperties = {
    fontFamily: 'system-ui',
    padding: 12,
    maxWidth: 1400,
    margin: '0 auto',
    minHeight: '100vh',
    backgroundColor: '#020617',
    color: '#e5e7eb',
  }

  return (
    <div style={containerStyle}>
      {/* TOP BUTTON BAR */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          alignItems: 'center',
          marginBottom: 12,
          flexWrap: 'wrap',
        }}
      >
        <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Familie-ukeplan</h1>

        <button onClick={() => setNow(new Date())}>I dag</button>

        <button
          onClick={() => setNow((d) => {
            const n = new Date(d)
            n.setDate(n.getDate() - 7)
            return n
          })}
        >
          ← Forrige
        </button>

        <button
          onClick={() => setNow((d) => {
            const n = new Date(d)
            n.setDate(n.getDate() + 7)
            return n
          })}
        >
          Neste →
        </button>

        {/* NEW ACTIVITY BUTTON */}
        <button
          onClick={() => {
            setSelected(null)

            // Sett default kalender (første i lista)
            setFormCalId(cals[0]?.id || '')

            // Nullstill skjema
            setForm({
              summary: '',
              date: '',
              start: '17:00',
              end: '18:00',
              allDay: true,
              location: '',
              description: '',
            })

            // Åpne modal
            setModalOpen(true)
          }}
          style={{
            marginLeft: 8,
            padding: '6px 10px',
            borderRadius: 999,
            border: '1px solid #4b5563',
            background: '#0f172a',
            color: '#ffffff',
          }}
        >
          Ny aktivitet
        </button>



        <div style={{ marginLeft: 'auto' }}>
          {authed ? (
            <button onClick={logout}>Logg ut</button>
          ) : (
            <button onClick={login}>Logg inn</button>
          )}
        </div>
      </div>
          {/* MODAL FOR NEW / EDIT EVENT */}
        {modalOpen && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.65)',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              zIndex: 9999,
              padding: 20,
            }}
            onClick={() => setModalOpen(false)}
          >
            <div
              style={{
                background: '#161b22',
                padding: 20,
                borderRadius: 12,
                border: '1px solid #30363d',
                width: '100%',
                maxWidth: 420,
                boxShadow: '0 8px 30px rgba(0,0,0,0.5)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <form
                onSubmit={selected ? updateEvent : createEvent}
                style={{ display: 'grid', gap: 12 }}
              >
                <h2 style={{ marginTop: 0 }}>
                  {selected ? 'Rediger avtale' : 'Ny avtale'}
                </h2>

                <label>
                  Tekst
                  <textarea
                    value={form.summary}
                    onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
                    required
                    style={{
                      background: '#0d1117',
                      color: '#e5e7eb',
                      borderColor: '#30363d',
                      minHeight: 60,
                      width: '100%',
                    }}
                  />
                </label>

                <label>
                  Dato
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                    required
                    style={{
                      background: '#0d1117',
                      color: '#e5e7eb',
                      borderColor: '#30363d',
                      width: '100%',
                    }}
                  />
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={form.allDay}
                    onChange={(e) => setForm((f) => ({ ...f, allDay: e.target.checked }))}
                  />
                  Hele dagen
                </label>

                {!form.allDay && (
                  <>
                    <label>
                      Start
                      <input
                        type="time"
                        value={form.start}
                        onChange={(e) => setForm((f) => ({ ...f, start: e.target.value }))}
                        style={{
                          background: '#0d1117',
                          color: '#e5e7eb',
                          borderColor: '#30363d',
                          width: '100%',
                        }}
                      />
                    </label>

                    <label>
                      Slutt
                      <input
                        type="time"
                        value={form.end}
                        onChange={(e) => setForm((f) => ({ ...f, end: e.target.value }))}
                        style={{
                          background: '#0d1117',
                          color: '#e5e7eb',
                          borderColor: '#30363d',
                          width: '100%',
                        }}
                      />
                    </label>
                  </>
                )}

                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    type="submit"
                    style={{
                      background: '#238636',
                      color: 'white',
                      flex: 1,
                      padding: '8px 0',
                      borderRadius: 6,
                      border: '1px solid #2ea043',
                    }}
                  >
                    {selected ? 'Lagre endringer' : 'Lagre'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    style={{
                      background: '#6e7681',
                      color: 'white',
                      flex: 1,
                      padding: '8px 0',
                      borderRadius: 6,
                      border: '1px solid #30363d',
                    }}
                  >
                    Avbryt
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      {/* CALENDAR SECTIONS — stay below */}
      {authed && (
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
                  background: '#020617',
                  boxShadow: '0 10px 25px rgba(0,0,0,0.4)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginBottom: 6,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 999,
                        background: color,
                      }}
                    />
                    <h2 style={{ margin: 0, fontSize: 16 }}>{cal.summary}</h2>
                    <label>
                      Kalender / Person
                      <select
                        value={formCalId}
                        onChange={(e) => setFormCalId(e.target.value)}
                        style={{
                          background: '#0d1117',
                          color: '#e5e7eb',
                          borderColor: '#30363d',
                          width: '100%',
                          padding: 6,
                          borderRadius: 6,
                        }}
                      >
                        {cals.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.summary}
                          </option>
                        ))}
                      </select>
                    </label>

                  </div>
                  <div style={{ fontSize: 12, opacity: 0.7 }}>
                    {evs.length} avtaler
                  </div>
                </div>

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
                      const s = e.start.dateTime || e.start.date
                      if (!s) return false
                      const ds = new Date(s)
                      return (
                        ds.getFullYear() === d.getFullYear() &&
                        ds.getMonth() === d.getMonth() &&
                        ds.getDate() === d.getDate()
                      )
                    })

                    return (
                      <div
                        key={key}
                        onClick={() => {
                          setSelected(null);
                          setModalOpen(true);
                          setFormCalId(cal.id)
                          setForm((f) => ({
                            ...f,
                            date: key,    // fyll inn dato automatisk
                            allDay: true, // hele dagen = standard
                          }))
                        }}
                        style={{
                          border: today ? `2px solid ${color}` : '1px solid #1f2937',
                          borderRadius: 8,
                          padding: 6,
                          minHeight: 90,
                          background: today ? '#111827' : '#020617',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ fontWeight: 700, marginBottom: 4, fontSize: 13 }}>
                          {d.toLocaleDateString('no-NO', {
                            weekday: 'short',
                            day: '2-digit',
                            month: 'short',
                          })}
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {dayEvents.map((e: any) => (
                            <div
                              key={e.id}
                              onClick={() => onSelectEvent(cal.id, e)}
                              style={{
                                border: '1px solid #374151',
                                borderRadius: 6,
                                padding: '4px 6px',
                                cursor: 'pointer',
                                background: '#1e3a8a',
                                color: '#f9fafb',
                              }}
                            >
                              <div style={{ fontWeight: 600, fontSize: 12 }}>
                                {e.summary}
                              </div>
                              <div style={{ fontSize: 11 }}>
                                {e.start.dateTime
                                  ? fmtTime(new Date(e.start.dateTime))
                                  : 'Hele dagen'}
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
    </div>
  )
}
