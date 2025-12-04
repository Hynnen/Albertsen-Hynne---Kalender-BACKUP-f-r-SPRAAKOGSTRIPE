import { NextResponse } from 'next/server'
import { calendarClientFromCookie } from '@/lib/oauth'
import { NewEvent } from '@/types'

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as NewEvent & {
      repeat?: string | null
    }

    const {
      calendarId = 'primary',
      summary,
      description,
      location,
      startISO,
      endISO,
      allDay,
      repeat,  // 👈 NYTT
    } = body

    const cal = await calendarClientFromCookie()

    const event: any = { summary, description, location }

    // 🔁 Gjentakende aktivitet (RRULE)
    if (repeat) {
      if (repeat === 'weekly') {
        event.recurrence = ['RRULE:FREQ=WEEKLY']
      } else if (repeat === 'biweekly') {
        event.recurrence = ['RRULE:FREQ=WEEKLY;INTERVAL=2']
      } else if (repeat === 'monthly') {
        event.recurrence = ['RRULE:FREQ=MONTHLY']
      }
      // (Hvis repeat har andre verdier, lar vi det bare være uten recurrence)
    }

    // ⏱️ Tid / heldag
    if (allDay) {
      // startISO / endISO er fortsatt full ISO fra frontend → klipper til dato
      const sd = startISO.slice(0, 10)
      const ed = endISO.slice(0, 10)
      event.start = { date: sd, timeZone: 'Europe/Oslo' }
      event.end = { date: ed, timeZone: 'Europe/Oslo' }
    } else {
      event.start = { dateTime: startISO, timeZone: 'Europe/Oslo' }
      event.end = { dateTime: endISO, timeZone: 'Europe/Oslo' }
    }

    const res = await cal.events.insert({ calendarId, requestBody: event })
    return NextResponse.json(res.data)
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 400 })
  }
}
