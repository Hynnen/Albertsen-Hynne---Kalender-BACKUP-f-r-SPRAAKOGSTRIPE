import { NextResponse } from 'next/server'
import { getOAuthClient } from '@/lib/oauth'
import { google } from 'googleapis'

export async function POST(req: Request) {
  try {
    const { calendarId, eventId } = await req.json()

    if (!calendarId || !eventId) {
      return NextResponse.json({ error: 'Missing data' }, { status: 400 })
    }

    // OAuth klienten
    const auth = await getOAuthClient()

    // Calendar API-klienten
    const calendar = google.calendar({ version: 'v3', auth })

    // Slett kun det ene eventet
    await calendar.events.delete({
      calendarId,
      eventId,
    })

    return NextResponse.json({ ok: true })
  } catch (e: any) {
    console.error('DELETE ERROR:', e)
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
