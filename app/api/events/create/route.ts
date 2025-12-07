import { NextResponse } from 'next/server'
import { calendarClientFromCookie } from '@/lib/oauth'
import { NewEvent } from '@/types'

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
    const body = (await req.json()) as NewEvent & {
      repeat?: string
      repeatUntil?: string
      startDate?: string
      endDate?: string
    }

    const {
      calendarId = 'primary',
      summary,
      description,
      location,
      startISO,
      endISO,
      allDay,
      repeat,
      repeatUntil,
      startDate,
      endDate,
    } = body

    const cal = await calendarClientFromCookie()

    const event: any = { summary, description, location }

    if (allDay) {
      const sd = (startDate || startISO || '').slice(0, 10)
      const ed = (endDate || endISO || '').slice(0, 10)

      if (!sd || !ed) {
        return NextResponse.json(
          { error: 'Missing start/end date for all-day event.' },
          { status: 400 }
        )
      }

      event.start = { date: sd, timeZone: 'Europe/Oslo' }
      event.end = { date: ed, timeZone: 'Europe/Oslo' }
    } else {
      if (!startISO || !endISO) {
        return NextResponse.json(
          { error: 'Missing startISO/endISO for timed event.' },
          { status: 400 }
        )
      }
      event.start = { dateTime: startISO, timeZone: 'Europe/Oslo' }
      event.end = { dateTime: endISO, timeZone: 'Europe/Oslo' }
    }

    const rrule = buildRRule(repeat, repeatUntil || null)
    if (rrule) {
      event.recurrence = [rrule]
    }

    const res = await cal.events.insert({ calendarId, requestBody: event })
    return NextResponse.json(res.data)
  } catch (e: any) {
    console.error('Create event error', e)
    return NextResponse.json({ error: e.message }, { status: 400 })
  }
}
