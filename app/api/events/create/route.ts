import { NextResponse } from 'next/server'
import { calendarClientFromCookie } from '@/lib/oauth'
import { NewEvent } from '@/types'

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as NewEvent & {
      repeat?: 'none' | 'weekly' | 'biweekly' | 'monthly'
    }

    const {
      calendarId = 'primary',
      summary,
      description,
      location,
      startISO,
      endISO,
      allDay,
      repeat = 'none',
    } = body

    const cal = await calendarClientFromCookie()

    const event: any = {
      summary,
      description,
      location,
    }

    // 🔁 Gjentakelse (RRULE)
    if (repeat && repeat !== 'none') {
      let rule: string | null = null

      switch (repeat) {
        case 'weekly':
          rule = 'RRULE:FREQ=WEEKLY'
          break
        case 'biweekly':
          rule = 'RRULE:FREQ=WEEKLY;INTERVAL=2'
          break
        case 'monthly':
          rule = 'RRULE:FREQ=MONTHLY'
          break
      }

      if (rule) {
        event.recurrence = [rule]
      }
    }

    // ⏰ Tid / heldag
    if (allDay) {
      // startISO / endISO kan være full ISO, vi tar bare dato-delen
      const sd = (startISO || '').slice(0, 10)
      const ed = (endISO || '').slice(0, 10)

      if (!sd || !ed) {
        throw new Error('Missing startISO/endISO for all-day event')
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

    const res = await cal.events.insert({ calendarId, requestBody: event })
    return NextResponse.json(res.data)
  } catch (e: any) {
    console.error('Create error', e)
    return NextResponse.json({ error: e.message }, { status: 400 })
  }
}
