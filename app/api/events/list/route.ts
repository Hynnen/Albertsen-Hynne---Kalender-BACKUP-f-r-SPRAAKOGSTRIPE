import { NextResponse } from 'next/server'
import { calendarClientFromCookie } from '@/lib/oauth'

export async function GET(req: Request) {
  try {
    const url = new URL(req.url)
    const timeMin = url.searchParams.get('timeMin')!
    const timeMax = url.searchParams.get('timeMax')!
    const calendarId = url.searchParams.get('calendarId') || 'primary'

    const cal = await calendarClientFromCookie()
    const res = await cal.events.list({
      calendarId,
      timeMin,
      timeMax,
      singleEvents: true,
      orderBy: 'startTime',
      timeZone: 'Europe/Oslo',
      maxResults: 250
    })
    return NextResponse.json(res.data.items || [])
  } catch (e:any) {
    return NextResponse.json({ error: e.message }, { status: 401 })
  }
}
