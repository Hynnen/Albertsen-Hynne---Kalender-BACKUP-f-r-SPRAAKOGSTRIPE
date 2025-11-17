import { NextResponse } from 'next/server'
import { calendarClientFromCookie } from '@/lib/oauth'

export async function POST(req: Request) {
  try {
    const body = await req.json() as { calendarId?: string, eventId: string }
    const { calendarId='primary', eventId } = body
    if (!eventId) throw new Error('eventId required')
    const cal = await calendarClientFromCookie()
    await cal.events.delete({ calendarId, eventId })
    return NextResponse.json({ ok: true })
  } catch (e:any) {
    return NextResponse.json({ error: e.message }, { status: 400 })
  }
}
