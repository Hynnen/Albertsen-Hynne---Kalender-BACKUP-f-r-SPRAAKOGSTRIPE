import { NextResponse } from 'next/server'
import { calendarClientFromCookie } from '@/lib/oauth'
import { NewEvent } from '@/types'

export async function POST(req: Request) {
  try {
    const body = await req.json() as NewEvent
    const { calendarId='primary', summary, description, location, startISO, endISO, allDay } = body
    const cal = await calendarClientFromCookie()

    const event:any = { summary, description, location }
    if (allDay) {
      const sd = startISO.slice(0,10)
      const ed = endISO.slice(0,10)
      event.start = { date: sd, timeZone: 'Europe/Oslo' }
      event.end   = { date: ed, timeZone: 'Europe/Oslo' }
    } else {
      event.start = { dateTime: startISO, timeZone: 'Europe/Oslo' }
      event.end   = { dateTime: endISO,   timeZone: 'Europe/Oslo' }
    }
    const res = await cal.events.insert({ calendarId, requestBody: event })
    return NextResponse.json(res.data)
  } catch (e:any) {
    return NextResponse.json({ error: e.message }, { status: 400 })
  }
}
