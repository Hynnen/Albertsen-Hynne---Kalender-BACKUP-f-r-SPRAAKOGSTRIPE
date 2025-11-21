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

    if (!calendarId || !eventId) {
      return NextResponse.json(
        { error: "Missing calendarId or eventId" },
        { status: 400 }
      );
    }

    const cal = await calendarClientFromCookie();

    const event: any = {
      summary,
      description,
      location,
    };

    if (allDay) {
      if (!startDate || !endDate) {
        return NextResponse.json(
          { error: "Missing startDate/endDate for allDay event" },
          { status: 400 }
        );
      }

      event.start = {
        date: startDate,
        timeZone: "Europe/Oslo",
      };
      event.end = {
        date: endDate,
        timeZone: "Europe/Oslo",
      };
    } else {
      if (!startISO || !endISO) {
        return NextResponse.json(
          { error: "Missing startISO/endISO for timed event" },
          { status: 400 }
        );
      }

      event.start = {
        dateTime: startISO,
        timeZone: "Europe/Oslo",
      };
      event.end = {
        dateTime: endISO,
        timeZone: "Europe/Oslo",
      };
    }

    const response = await cal.events.patch({
      calendarId,
      eventId,
      requestBody: event,
    });

    return NextResponse.json(response.data);
  } catch (e: any) {
    console.error("Update error:", e);
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
}
