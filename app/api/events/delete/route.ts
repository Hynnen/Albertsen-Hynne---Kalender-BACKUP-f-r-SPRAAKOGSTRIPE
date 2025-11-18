import { NextResponse } from 'next/server'
import { calendarClientFromCookie } from '@/lib/oauth'

export async function POST(req: Request) {
  try {
    const { calendarId, eventId } = await req.json()

    if (!calendarId || !eventId) {
      return NextResponse.json({ error: 'Missing data' }, { status: 400 })
    }

    // Denne FUNGERER – den henter refresh_token riktig
    const calendar = await calendarClientFromCookie()

    await calendar.events.delete({
      calendarId,
      eventId,
    })

    return NextResponse.json({ ok: true })
  } catch (err: any) {
    console.error('DELETE ERROR:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
