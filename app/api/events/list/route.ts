// app/api/events/list/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const OSLO_YMD = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Oslo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function ymdOsloFromTs(ts: string) {
  return OSLO_YMD.format(new Date(ts)); // YYYY-MM-DD i Europe/Oslo
}

function ymdOsloFromDate(d: Date) {
  return OSLO_YMD.format(d); // YYYY-MM-DD i Europe/Oslo
}

// Day-math på YYYY-MM-DD uten timezone-problemer
function parseYmdToUtcDate(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
}

function addDaysYmd(ymd: string, days: number) {
  const dt = parseYmdToUtcDate(ymd);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function diffDaysYmd(startYmd: string, endYmd: string) {
  const a = parseYmdToUtcDate(startYmd).getTime();
  const b = parseYmdToUtcDate(endYmd).getTime();
  return Math.round((b - a) / 86400000);
}

function addMonthsClampedUTC(d: Date, months: number) {
  // UTC-basert månedssprang; holder samme UTC-tid (kan gi 1t "drift" over DST i lokal tid for timed events)
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth();
  const day = d.getUTCDate();

  const first = new Date(Date.UTC(year, month + months, 1, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(day, lastDay));
  return first;
}

type RepeatRule = {
  frequency: "weekly" | "biweekly" | "monthly";
  until: string | null;      // YYYY-MM-DD (lokal Oslo-dato)
  exdates?: string[];        // YYYY-MM-DD (lokal Oslo-dato)
};

type DbEventRow = {
  id: string;
  title: string | null;
  description: string | null;
  starts_at: string;
  ends_at: string;
  all_day: boolean | null;
  calendar_id: string;
  color: string | null;
  repeat_rule: RepeatRule | null;

  // overrides (må finnes i DB for at select skal funke)
  parent_event_id: string | null;
  original_date: string | null; // date -> "YYYY-MM-DD"
};

export async function GET(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const calendarId = url.searchParams.get("calendarId");
  const timeMin = url.searchParams.get("timeMin");
  const timeMax = url.searchParams.get("timeMax");

  if (!calendarId) return NextResponse.json({ error: "Missing calendarId" }, { status: 400 });
  if (!timeMin || !timeMax) return NextResponse.json({ error: "Missing timeMin/timeMax" }, { status: 400 });

  const rangeStart = new Date(timeMin);
  const rangeEnd = new Date(timeMax);

  // Hent:
  // 1) vanlige events som overlapper range
  // 2) masters med repeat_rule (selv om de ikke overlapper) – vi ekspanderer selv
  // 3) overrides (parent_event_id != null) som overlapper range
  const { data, error } = await supabase
    .from("events")
    .select(
      "id, title, description, starts_at, ends_at, all_day, calendar_id, color, repeat_rule, parent_event_id, original_date"
    )
    .eq("id", calendarId)
    .or(
      [
        // vanlige (ikke-repeat) events som overlapper
        `and(repeat_rule.is.null,parent_event_id.is.null,starts_at.lt.${timeMax},ends_at.gt.${timeMin})`,
        // overrides overlapper
        `and(repeat_rule.is.null,parent_event_id.not.is.null,starts_at.lt.${timeMax},ends_at.gt.${timeMin})`,
        // masters med repeat_rule (trenger kun starts_at < timeMax)
        `and(repeat_rule.not.is.null,parent_event_id.is.null,starts_at.lt.${timeMax})`,
      ].join(",")
    )
    .order("starts_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const rows = (data ?? []) as DbEventRow[];

  const masters = rows.filter((e) => !!e.repeat_rule && !e.parent_event_id);
  const overrides = rows.filter((e) => !!e.parent_event_id && !e.repeat_rule);
  const normals = rows.filter((e) => !e.repeat_rule && !e.parent_event_id);

  // Map overrides: `${parentId}|${YYYY-MM-DD}`
  const overrideMap = new Map<string, DbEventRow>();
  for (const o of overrides) {
    const od = o.original_date ? String(o.original_date).slice(0, 10) : null;
    if (od) overrideMap.set(`${o.parent_event_id}|${od}`, o);
  }

  const items: any[] = [];

  // 1) Legg inn vanlige events direkte
  for (const e of normals) {
    items.push({
      id: e.id,
      summary: e.title ?? "",
      description: e.description ?? undefined,
      start: e.all_day ? { date: ymdOsloFromTs(String(e.starts_at)) } : { dateTime: e.starts_at },
      end:   e.all_day ? { date: ymdOsloFromTs(String(e.ends_at)) }   : { dateTime: e.ends_at },
      allDay: e.all_day ?? false,
      calendarId: e.calendar_id,
      color: e.color ?? undefined,
      repeat_rule: null,
    });
  }

  // 2) Expand masters -> forekomster i range
  for (const m of masters) {
    const rr = m.repeat_rule as RepeatRule;
    if (!rr?.frequency) continue;

    const exdates = Array.isArray(rr.exdates) ? rr.exdates : [];
    const untilYmd = rr.until ? String(rr.until).slice(0, 10) : null;

    const isAllDay = !!m.all_day;

    if (isAllDay) {
      // Heldag: jobb i YYYY-MM-DD (Oslo) for å unngå DST-problemer
      const masterStartYmd = ymdOsloFromTs(m.starts_at);
      const masterEndYmd = ymdOsloFromTs(m.ends_at); // end er eksklusiv dag
      const durationDays = Math.max(1, diffDaysYmd(masterStartYmd, masterEndYmd));

      // Finn første forekomst som kan overlappe range (grovt: gå fra masterStart og step frem)
      // Vi kan iterere til rangeEnd (ukevisning, så lite)
      let occYmd = masterStartYmd;

      while (true) {
        // stopp når vi er forbi rangeEnd (dato)
        const occStartUtc = parseYmdToUtcDate(occYmd);
        if (occStartUtc >= rangeEnd) break;

        // stopp på until (inkluderende)
        if (untilYmd && occYmd > untilYmd) break;

        const occEndYmd = addDaysYmd(occYmd, durationDays);

        // Overlapper range?
        // Vi sammenligner datoer med range som Date: bruk UTC-midnight som proxy, funker for heldag i ukevisning
        const occStartAsDate = parseYmdToUtcDate(occYmd);
        const occEndAsDate = parseYmdToUtcDate(occEndYmd);

        if (occStartAsDate < rangeEnd && occEndAsDate > rangeStart) {
          const key = `${m.id}|${occYmd}`;
          const ov = overrideMap.get(key);

          // 1) Override vinner alltid
          if (ov) {
            items.push({
              id: ov.id,
              recurringEventId: m.id,
              summary: ov.title ?? "",
              description: ov.description ?? undefined,
              start: ov.all_day ? { date: ymdOsloFromTs(String(ov.starts_at)) } : { dateTime: ov.starts_at },
              end:   ov.all_day ? { date: ymdOsloFromTs(String(ov.ends_at)) }   : { dateTime: ov.ends_at },
              allDay: ov.all_day ?? false,
              calendarId: ov.calendar_id,
              color: ov.color ?? undefined,
              repeat_rule: rr,
            });
            continue;
          }

          // 2) Hvis det ikke finnes override og datoen er exdate => skip
          if (exdates.includes(occYmd)) {
            continue;
          }

          // 3) Ellers: vis master-forekomst
          items.push({
            id: `${m.id}_${occYmd}`,
            recurringEventId: m.id,
            summary: m.title ?? "",
            description: m.description ?? undefined,
            start: { date: occYmd },
            end: { date: occEndYmd },
            allDay: true,
            calendarId: m.calendar_id,
            color: m.color ?? undefined,
            repeat_rule: rr,
          });

        }

        // next
        if (rr.frequency === "monthly") {
          // Month-step på dato-nivå: bruk UTC-date math på ymd
          const d = parseYmdToUtcDate(occYmd);
          const next = addMonthsClampedUTC(d, 1);
          occYmd = next.toISOString().slice(0, 10);
        } else {
          const step = rr.frequency === "biweekly" ? 14 : 7;
          occYmd = addDaysYmd(occYmd, step);
        }
      }

      continue;
    }

    // Timed event: enklere (UTC-step). OBS: kan gi 1 time "drift" over DST hvis dere forventer fast lokal tid.
    const masterStart = new Date(m.starts_at);
    const masterEnd = new Date(m.ends_at);
    const durationMs = masterEnd.getTime() - masterStart.getTime();

    let cur = new Date(masterStart);
    while (true) {
      if (cur >= rangeEnd) break;

      const occDateOslo = ymdOsloFromDate(cur);
      if (untilYmd && occDateOslo > untilYmd) break;

      const occEnd = new Date(cur.getTime() + durationMs);

      if (cur < rangeEnd && occEnd > rangeStart) {
        const key = `${m.id}|${occDateOslo}`;
        const ov = overrideMap.get(key);

        if (ov) {
          items.push({
            id: ov.id,
            recurringEventId: m.id,
            summary: ov.title ?? "",
            description: ov.description ?? undefined,
            start: ov.all_day ? { date: ymdOsloFromTs(String(ov.starts_at)) } : { dateTime: ov.starts_at },
            end:   ov.all_day ? { date: ymdOsloFromTs(String(ov.ends_at)) }   : { dateTime: ov.ends_at },
            allDay: ov.all_day ?? false,
            calendarId: ov.calendar_id,
            color: ov.color ?? undefined,
            repeat_rule: rr,
          });
          continue;
        }

        if (exdates.includes(occDateOslo)) {
          continue;
        }

        items.push({
          id: `${m.id}_${occDateOslo}`,
          recurringEventId: m.id,
          summary: m.title ?? "",
          description: m.description ?? undefined,
          start: { dateTime: cur.toISOString() },
          end: { dateTime: new Date(cur.getTime() + durationMs).toISOString() },
          allDay: false,
          calendarId: m.calendar_id,
          color: m.color ?? undefined,
          repeat_rule: rr,
        });

      }

      // next
      if (rr.frequency === "monthly") cur = addMonthsClampedUTC(cur, 1);
      else {
        const step = rr.frequency === "biweekly" ? 14 : 7;
        cur = new Date(cur);
        cur.setUTCDate(cur.getUTCDate() + step);
      }
    }
  }

  // Sortér
  items.sort((a, b) => {
    const as = a.start?.dateTime
      ? new Date(a.start.dateTime).getTime()
      : parseYmdToUtcDate(a.start.date).getTime();
    const bs = b.start?.dateTime
      ? new Date(b.start.dateTime).getTime()
      : parseYmdToUtcDate(b.start.date).getTime();
    return as - bs;
  });

  return NextResponse.json({ items });
}
