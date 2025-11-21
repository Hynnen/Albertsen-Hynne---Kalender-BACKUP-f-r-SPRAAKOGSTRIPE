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

    // Hent eksisterende event fra Google
    const existing = await cal.events.get({
      calendarId,
      eventId,
    });

    const wasAllDay = !!existing.data.start?.date; // true hvis opprettet som heldag

    // --- PATCH 1: Dersom all-day → timed ---
    if (wasAllDay && !allDay) {
      await cal.events.patch({
        calendarId,
        eventId,
        requestBody: {
          start: {},
          end: {},
        },
      });
    }

    // --- PATCH 2: Sett nye data ---
    let eventBody: any = {
      summary,
      description,
      location,
    };

    if (allDay) {
      eventBody.start = {
        date: startDate,
        timeZone: "Europe/Oslo",
      };
      eventBody.end = {
        date: endDate,
        timeZone: "Europe/Oslo",
      };
    } else {
      eventBody.start = {
        dateTime: startISO,
        timeZone: "Europe/Oslo",
      };
      eventBody.end = {
        dateTime: endISO,
        timeZone: "Europe/Oslo",
      };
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
