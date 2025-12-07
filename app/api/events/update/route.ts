import { NextResponse } from 'next/server'
import { calendarClientFromCookie } from '@/lib/oauth'

function buildRRule(repeat?: string, repeatUntil?: string | null) {
  if (!repeat) return null

  const parts: string[] = []

  switch (repeat) {
    case 'weekly':
      parts.push('FREQ=WEEKLY')
      break
    case 'biweekly':
      parts.push('FREQ=WEEKLY', 'INTERVAL=2')
      break
    case 'monthly':
      parts.push('FREQ=MONTHLY')
      break
    default:
      return null
  }

  if (repeatUntil) {
    const [y, m, d] = repeatUntil.split('-').map(Number)
    if (!Number.isNaN(y) && !Number.isNaN(m) && !Number.isNaN(d)) {
      const until =
        String(y).padStart(4, '0') +
        String(m).padStart(2, '0') +
        String(d).padStart(2, '0') +
        'T235959Z'
      parts.push(`UNTIL=${until}`)
    }
  }

  return 'RRULE:' + parts.join(';')
}

export async function POST(req: Request) {
  try {
    const body = await req.json()

    const {
      calendarId,
      eventId,
      masterId,
      summary,
      description,
      location,
      allDay,
      startISO,
      endISO,
      startDate,
      endDate,
      scope,
      repeat,
      repeatUntil,
    } = body as {
      calendarId: string
      eventId: string
      masterId?: string
      summary?: string
      description?: string
      location?: string
      allDay?: boolean
      startISO?: string
      endISO?: string
      startDate?: string
      endDate?: string
      scope?: 'single' | 'series'
      repeat?: string
      repeatUntil?: string
    }

    const cal = await calendarClientFromCookie()

    const baseEvent: any = {
      summary,
      description,
      location,
    }

    const useAllDay = !!allDay

    if (useAllDay) {
      const sd = (startDate || startISO || '').slice(0, 10)
      const ed = (endDate || endISO || '').slice(0, 10)

      if (!sd || !ed) {
        return NextResponse.json(
          { error: 'Missing start/end date for all-day event.' },
          { status: 400 }
        )
      }

      baseEvent.start = { date: sd, timeZone: 'Europe/Oslo' }
      baseEvent.end = { date: ed, timeZone: 'Europe/Oslo' }
    } else {
      if (!startISO || !endISO) {
        return NextResponse.json(
          { error: 'Missing startISO/endISO for timed event.' },
          { status: 400 }
        )
      }
      baseEvent.start = { dateTime: startISO, timeZone: 'Europe/Oslo' }
      baseEvent.end = { dateTime: endISO, timeZone: 'Europe/Oslo' }
    }

    const isSeriesEdit = scope === 'series' && (masterId || eventId)

    if (isSeriesEdit) {
      const e: any = { ...baseEvent }
      const rrule = buildRRule(repeat, repeatUntil || null)
      if (rrule) {
        e.recurrence = [rrule]
      } else {
        e.recurrence = null
      }

      const res = await cal.events.patch({
        calendarId,
        eventId: masterId || eventId,
        requestBody: e,
      })
      return NextResponse.json(res.data)
    } else {
      // enkelt forekomst (også innen serie → gir "exception instance")
      const res = await cal.events.patch({
        calendarId,
        eventId,
        requestBody: baseEvent,
      })
      return NextResponse.json(res.data)
    }
  } catch (e: any) {
    console.error('Update event error', e)
    return NextResponse.json({ error: e.message }, { status: 400 })
  }
}
