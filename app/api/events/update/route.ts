import { NextResponse } from 'next/server'
import { calendarClientFromCookie } from '@/lib/oauth'

type UpdateBody = {
  calendarId: string
  eventId: string
  summary?: string
  description?: string
  location?: string
  allDay: boolean
  startISO?: string
  endISO?: string
  startDate?: string
  endDate?: string
  scope?: 'single' | 'series'
  masterEventId?: string
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as UpdateBody

    const {
      calendarId,
      eventId,
      summary,
      description,
      location,
      allDay,
      startISO,
      endISO,
      startDate,
      endDate,
      scope = 'single',
      masterEventId,
    } = body

    const cal = await calendarClientFromCookie()

    // 👇 Hvis bruker velger "hele serien", oppdaterer vi master-eventet
    const idToUpdate =
      scope === 'series' && masterEventId ? masterEventId : eventId

    const event: any = {
      summary,
      description,
      location,
    }

    if (allDay) {
      const sd = (startDate || startISO || '').slice(0, 10)
      const ed = (endDate || endISO || '').slice(0, 10)

      if (!sd || !ed) {
        throw new Error('Missing startDate/endDate for all-day event')
      }

      event.start = { date: sd, timeZone: 'Europe/Oslo' }
      event.end = { date: ed, timeZone: 'Europe/Oslo' }
    } else {
      if (!startISO || !endISO) {
        throw new Error('Missing startISO/endISO for timed event')
      }

      event.start = { dateTime: startISO, timeZone: 'Europe/Oslo' }
      event.end = { dateTime: endISO, timeZone: 'Europe/Oslo' }
    }

    const res = await cal.events.patch({
      calendarId,
      eventId: idToUpdate,
      requestBody: event,
    })

    return NextResponse.json(res.data)
  } catch (e: any) {
    console.error('Update error', e)
    return NextResponse.json({ error: e.message }, { status: 400 })
  }
}
