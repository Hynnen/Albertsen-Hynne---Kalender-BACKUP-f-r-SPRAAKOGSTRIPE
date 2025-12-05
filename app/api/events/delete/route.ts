import { NextResponse } from 'next/server'
import { calendarClientFromCookie } from '@/lib/oauth'

export async function POST(req: Request) {
  try {
    const { calendarId, eventId } = await req.json() as {
      calendarId: string
      eventId: string
    }

    const cal = await calendarClientFromCookie()

    await cal.events.delete({
      calendarId,
      eventId,
    })

    return NextResponse.json({ ok: true })
  } catch (e: any) {
    console.error('Delete error', e)
    return NextResponse.json({ error: e.message }, { status: 400 })
  }
}
