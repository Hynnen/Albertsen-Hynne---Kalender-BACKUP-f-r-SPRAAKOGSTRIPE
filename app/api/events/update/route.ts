import { NextResponse } from 'next/server'
import { calendarClientFromCookie } from '@/lib/oauth'
import { UpdateEvent } from '@/types'

export async function POST(req: Request) {
  try {
    const body = await req.json() as UpdateEvent
    const { calendarId='primary', eventId, summary, description, location, startISO, endISO, allDay } = body
    if (!eventId) throw new Error('eventId required')

    const cal = await calendarClientFromCookie()
    const evt:any = { summary, description, location }

    if (allDay !== undefined) {
      if (allDay) {
        if (!startISO || !endISO) throw new Error('startISO/endISO required for allDay')
        const sd = startISO.slice(0,10)
        const ed = endISO.slice(0,10)
        evt.start = { date: sd, timeZone: 'Europe/Oslo' }
        evt.end   = { date: ed, timeZone: 'Europe/Oslo' }
      } else {
        if (!startISO || !endISO) throw new Error('startISO/endISO required')
        evt.start = { dateTime: startISO, timeZone: 'Europe/Oslo' }
        evt.end   = { dateTime: endISO,   timeZone: 'Europe/Oslo' }
      }
    } else if (startISO && endISO) {
      evt.start = { dateTime: startISO, timeZone: 'Europe/Oslo' }
      evt.end   = { dateTime: endISO,   timeZone: 'Europe/Oslo' }
    }

    const res = await cal.events.patch({ calendarId, eventId, requestBody: evt })
    return NextResponse.json(res.data)
  } catch (e:any) {
    return NextResponse.json({ error: e.message }, { status: 400 })
  }
}
