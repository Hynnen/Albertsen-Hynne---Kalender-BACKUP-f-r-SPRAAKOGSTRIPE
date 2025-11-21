import { NextResponse } from "next/server";
import { calendarClientFromCookie } from "@/lib/oauth";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      calendarId,
      eventId,
      summary,
      location,
      description,
      allDay,
      startISO,
      endISO,
    } = body;

    const cal = await calendarClientFromCookie();

    const event: any = {
      summary,
      location,
      description,
    };

    if (allDay) {
      const sd = startISO.slice(0, 10);
      const ed = endISO.slice(0, 10);

      event.start = { date: sd, timeZone: "Europe/Oslo" };
      event.end = { date: ed, timeZone: "Europe/Oslo" };
    } else {
      event.start = { dateTime: startISO, timeZone: "Europe/Oslo" };
      event.end = { dateTime: endISO, timeZone: "Europe/Oslo" };
    }

    const res = await cal.events.patch({
      calendarId,
      eventId,
      requestBody: event,
    });

    return NextResponse.json(res.data);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
