import { NextResponse } from "next/server";
import { calendarClientFromCookie } from "@/lib/oauth";

export async function POST(req: Request) {
  try {
    const body = await req.json();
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
    } = body;

    const cal = await calendarClientFromCookie();

    // Hent eksisterende event
    const existing = await cal.events.get({ calendarId, eventId });
    const wasAllDay = !!existing.data.start?.date;

    // --- CASE 1: type endres (allDay ↔ timed) → delete + recreate ---
    if (wasAllDay !== allDay) {
      // 1) Slett gammel
      await cal.events.delete({ calendarId, eventId });

      // 2) Lag ny
      const newEvent: any = { summary, description, location };

      if (allDay) {
        newEvent.start = { date: startDate, timeZone: "Europe/Oslo" };
        newEvent.end = { date: endDate, timeZone: "Europe/Oslo" };
      } else {
        newEvent.start = { dateTime: startISO, timeZone: "Europe/Oslo" };
        newEvent.end = { dateTime: endISO, timeZone: "Europe/Oslo" };
      }

      const created = await cal.events.insert({
        calendarId,
        requestBody: newEvent,
      });

      return NextResponse.json(created.data);
    }

    // --- CASE 2: samme type → patch fungerer ---
    const eventBody: any = {
      summary,
      description,
      location,
    };

    if (allDay) {
      eventBody.start = { date: startDate, timeZone: "Europe/Oslo" };
      eventBody.end = { date: endDate, timeZone: "Europe/Oslo" };
    } else {
      eventBody.start = { dateTime: startISO, timeZone: "Europe/Oslo" };
      eventBody.end = { dateTime: endISO, timeZone: "Europe/Oslo" };
    }

    const updated = await cal.events.patch({
      calendarId,
      eventId,
      requestBody: eventBody,
    });

    return NextResponse.json(updated.data);

  } catch (err: any) {
    console.error("UPDATE ERROR:", err);
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
