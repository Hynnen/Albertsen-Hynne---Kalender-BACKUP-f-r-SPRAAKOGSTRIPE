import { NextResponse } from 'next/server'
import { calendarClientFromCookie } from '@/lib/oauth'

type RepeatType = 'none' | 'weekly' | 'biweekly' | 'monthly'
type EditScope = 'single' | 'series'

export async function POST(req: Request) {
  try {
    const body = await req.json() as {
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
      repeat?: RepeatType
      editScope?: EditScope
      recurringEventId?: string | null
    }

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
      repeat = 'none',
      editScope = 'single',
      recurringEventId,
    } = body

    const cal = await calendarClientFromCookie()

    // Helper: bygg Google-event body (start, end, recurrence)
    const buildEventBody = () => {
      const ev: any = {
        summary,
        description,
        location,
      }

      // 🔁 recurrence (RRULE)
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
          ev.recurrence = [rule]
        }
      }

      // ⏰ tid / heldag
      if (allDay) {
        const sd = startDate
        const ed = endDate
        if (!sd || !ed) {
          throw new Error('Missing startDate/endDate for all-day event')
        }

        ev.start = { date: sd, timeZone: 'Europe/Oslo' }
        ev.end = { date: ed, timeZone: 'Europe/Oslo' }
      } else {
        if (!startISO || !endISO) {
          throw new Error('Missing startISO/endISO for timed event')
        }

        ev.start = { dateTime: startISO, timeZone: 'Europe/Oslo' }
        ev.end = { dateTime: endISO, timeZone: 'Europe/Oslo' }
      }

      return ev
    }

    //
    // CASE 1: "Kun denne dagen" på en hendelse som tilhører en serie
    //
    if (editScope === 'single' && recurringEventId) {
      // 1) Avlys / slett forekomsten i serien
      await cal.events.delete({
        calendarId,
        eventId, // dette er instans-id'en for akkurat denne dagen
      })

      // 2) Opprett en NY, helt vanlig hendelse (uten recurrence)
      const singleBody = buildEventBody()
      delete singleBody.recurrence // viktig: denne skal ikke lenger være del av serien

      const inserted = await cal.events.insert({
        calendarId,
        requestBody: singleBody,
      })

      return NextResponse.json(inserted.data)
    }

    //
    // CASE 2: "Hele serien" – oppdater master-event (recurringEventId)
    //
    if (editScope === 'series' && recurringEventId) {
      const seriesBody = buildEventBody()

      const updatedSeries = await cal.events.patch({
        calendarId,
        eventId: recurringEventId, // master-event
        requestBody: seriesBody,
      })

      return NextResponse.json(updatedSeries.data)
    }

    //
    // CASE 3: Vanlig enkelthendelse (ikke del av serie)
    //
    const normalBody = buildEventBody()

    const updatedSingle = await cal.events.patch({
      calendarId,
      eventId, // vanlig event
      requestBody: normalBody,
    })

    return NextResponse.json(updatedSingle.data)
  } catch (e: any) {
    console.error('Update error', e)
    return NextResponse.json({ error: e.message }, { status: 400 })
  }
}
