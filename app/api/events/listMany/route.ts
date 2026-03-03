// app/api/events/listMany/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  makeCacheKey,
  getCache,
  setCache,
  getInflight,
  setInflight,
  deleteInflight,
} from "@/lib/eventsListCache";

export const runtime = "nodejs";

const OSLO_YMD = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Oslo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const OSLO_PARTS = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Oslo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function ymdOsloFromTs(ts: string) {
  return OSLO_YMD.format(new Date(ts)); // YYYY-MM-DD
}
function ymdOsloFromDate(d: Date) {
  return OSLO_YMD.format(d); // YYYY-MM-DD
}

function parseYmdToUtcDate(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
}
function dayNumber(ymd: string) {
  return Math.floor(parseYmdToUtcDate(ymd).getTime() / 86400000);
}
function addDaysYmd(ymd: string, days: number) {
  const dt = parseYmdToUtcDate(ymd);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}
function diffDaysYmd(startYmd: string, endYmd: string) {
  return Math.round((parseYmdToUtcDate(endYmd).getTime() - parseYmdToUtcDate(startYmd).getTime()) / 86400000);
}
function addMonthsClampedUTC(d: Date, months: number) {
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth();
  const day = d.getUTCDate();

  const first = new Date(
    Date.UTC(
      year,
      month + months,
      1,
      d.getUTCHours(),
      d.getUTCMinutes(),
      d.getUTCSeconds(),
      d.getUTCMilliseconds()
    )
  );
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(day, lastDay));
  return first;
}

function dow1to7(ymd: string) {
  const d = parseYmdToUtcDate(ymd);
  const u = d.getUTCDay(); // 0=Sun..6=Sat
  return u === 0 ? 7 : u;  // 1=Mon..7=Sun
}

function startOfWeekMondayYmd(ymd: string) {
  return addDaysYmd(ymd, -(dow1to7(ymd) - 1));
}

function nextMonthlyYmdFromAnchor(anchorYmd: string, monthsToAdd: number, targetDay: number) {
  const a = parseYmdToUtcDate(anchorYmd);
  const first = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + monthsToAdd, 1, 0, 0, 0, 0));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(Math.max(1, targetDay), lastDay));
  return first.toISOString().slice(0, 10);
}

function isTimeOfDay(s: any): s is string {
  if (typeof s !== "string") return false;
  if (!/^\d{2}:\d{2}$/.test(s)) return false;
  const hh = +s.slice(0, 2);
  const mm = +s.slice(3, 5);
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
}

function hmOsloFromTs(ts: string) {
  const parts = OSLO_PARTS.formatToParts(new Date(ts));
  const h = parts.find((p) => p.type === "hour")?.value ?? "00";
  const m = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${h}:${m}`;
}

/**
 * Konverter (ymd + hh:mm) i Oslo til UTC Date (DST-sikker).
 * Iterativ "snap" til riktig lokal tid.
 */
function osloLocalToUtc(ymd: string, hm: string) {
  const [y, mo, d] = ymd.split("-").map(Number);
  const hh = +hm.slice(0, 2);
  const mm = +hm.slice(3, 5);

  let guess = new Date(Date.UTC(y, mo - 1, d, hh, mm, 0, 0));
  const desiredTotal = dayNumber(ymd) * 1440 + hh * 60 + mm;

  for (let i = 0; i < 4; i++) {
    const parts = OSLO_PARTS.formatToParts(guess);
    const yy = parts.find((p) => p.type === "year")?.value ?? "1970";
    const m2 = parts.find((p) => p.type === "month")?.value ?? "01";
    const d2 = parts.find((p) => p.type === "day")?.value ?? "01";
    const h2 = parts.find((p) => p.type === "hour")?.value ?? "00";
    const mi2 = parts.find((p) => p.type === "minute")?.value ?? "00";
    const gotYmd = `${yy}-${m2}-${d2}`;
    const gotTotal = dayNumber(gotYmd) * 1440 + (+h2) * 60 + (+mi2);

    const diffMin = desiredTotal - gotTotal;
    if (diffMin === 0) break;
    guess = new Date(guess.getTime() + diffMin * 60000);
  }

  return guess;
}

type RepeatFrequency = "daily" | "weekly" | "biweekly" | "monthly";

type RepeatRuleV2 = {
  frequency: RepeatFrequency;
  interval?: number;        // default 1. (biweekly kan fortsatt brukes, eller weekly+interval=2)
  until: string | null;     // YYYY-MM-DD (Oslo)
  exdates?: string[];       // YYYY-MM-DD (Oslo)
  tz?: "Europe/Oslo";

  // timed (valgfritt, ellers avledes fra master starts_at/ends_at)
  timeOfDay?: string;       // HH:mm
  durationMinutes?: number; // minutes

  // valgfri “avansert” (MVP-støtte)
  byWeekday?: number[];     // 1=Mon ... 7=Sun
  byMonthDay?: number;      // 1..31 (fallback = master start sin day-of-month)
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
  repeat_rule: RepeatRuleV2 | null;
  parent_event_id: string | null;
  original_date: string | null; // YYYY-MM-DD
};

type ListManyInput = {
  calendarIds: string[];
  timeMin: string; // ISO
  timeMax: string; // ISO
  noCache?: boolean; // skip server cache (used by force-refresh after create/update/delete)
};

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as ListManyInput | null;
  const calendarIdsRaw = Array.isArray(body?.calendarIds) ? body!.calendarIds : [];
  const calendarIds = Array.from(new Set(calendarIdsRaw));
  const timeMin = body?.timeMin;
  const timeMax = body?.timeMax;

  if (!calendarIds.length) return NextResponse.json({ itemsByCal: {} });
  if (!timeMin || !timeMax) return NextResponse.json({ error: "Missing timeMin/timeMax" }, { status: 400 });

  const noCache = !!body?.noCache;
  const key = makeCacheKey(user.id, calendarIds, timeMin, timeMax);

  if (!noCache) {
    const cached = getCache(key);
    if (cached) {
      return NextResponse.json(cached, {
        headers: { "Cache-Control": "private, max-age=15", "X-Cache": "HIT" },
      });
    }

    const existing = getInflight(key);
    if (existing) {
      const payload = await existing;
      return NextResponse.json(payload, {
        headers: { "Cache-Control": "private, max-age=15", "X-Cache": "HIT" },
      });
    }
  }

  const p = (async () => {
    const rangeStart = new Date(timeMin);
    const rangeEnd = new Date(timeMax);

    // overlap (normals + overrides): repeat_rule IS NULL
    const { data: overlapRows, error: overlapErr } = await supabase
      .from("events")
      .select(
        "id, title, description, starts_at, ends_at, all_day, calendar_id, color, repeat_rule, parent_event_id, original_date"
      )
      .in("calendar_id", calendarIds)
      .is("repeat_rule", null)
      .lt("starts_at", timeMax)
      .gt("ends_at", timeMin);

    if (overlapErr) throw new Error(overlapErr.message);

    // masters: repeat_rule NOT NULL + parent_event_id IS NULL
    const { data: masterRows, error: masterErr } = await supabase
      .from("events")
      .select(
        "id, title, description, starts_at, ends_at, all_day, calendar_id, color, repeat_rule, parent_event_id, original_date"
      )
      .in("calendar_id", calendarIds)
      .not("repeat_rule", "is", null)
      .is("parent_event_id", null)
      .lt("starts_at", timeMax);

    if (masterErr) throw new Error(masterErr.message);

    const overlap = (overlapRows ?? []) as DbEventRow[];
    const masters = (masterRows ?? []) as DbEventRow[];

    const normalsByCal: Record<string, DbEventRow[]> = {};
    const overridesByCal: Record<string, DbEventRow[]> = {};
    for (const cid of calendarIds) {
      normalsByCal[cid] = [];
      overridesByCal[cid] = [];
    }
    for (const r of overlap) {
      if (r.parent_event_id) overridesByCal[r.calendar_id]?.push(r);
      else normalsByCal[r.calendar_id]?.push(r);
    }

    // overrideMap per kalender: `${parentId}|${original_date}`
    const overrideMapByCal: Record<string, Map<string, DbEventRow>> = {};
    for (const cid of calendarIds) {
      const map = new Map<string, DbEventRow>();
      for (const o of overridesByCal[cid] ?? []) {
        const od = o.original_date ? String(o.original_date).slice(0, 10) : null;
        if (od) map.set(`${o.parent_event_id}|${od}`, o);
      }
      overrideMapByCal[cid] = map;
    }

    const itemsByCal: Record<string, any[]> = {};
    for (const cid of calendarIds) itemsByCal[cid] = [];

    // A) vanlige events
    for (const cid of calendarIds) {
      for (const e of normalsByCal[cid] ?? []) {
        itemsByCal[cid].push({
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
    }

    // B) expand masters (DST-sikker for timed)
    for (const m of masters) {
        const cid = m.calendar_id;
        const rr = (m.repeat_rule ?? null) as RepeatRuleV2 | null;
        if (!rr?.frequency) continue;

        const exdates = Array.isArray(rr.exdates) ? rr.exdates.map((d) => String(d).slice(0, 10)) : [];
        const untilYmd = rr.until ? String(rr.until).slice(0, 10) : null;
        const overrideMap = overrideMapByCal[cid] ?? new Map<string, DbEventRow>();
        const isAllDay = !!m.all_day;

        const masterStartYmd = ymdOsloFromTs(m.starts_at);
        const masterEndYmd = ymdOsloFromTs(m.ends_at);

        const interval = typeof rr.interval === "number" && rr.interval > 0 ? Math.floor(rr.interval) : 1;
        const exSet = new Set(exdates);

        const targetDay =
          typeof rr.byMonthDay === "number" && rr.byMonthDay >= 1 && rr.byMonthDay <= 31
            ? Math.floor(rr.byMonthDay)
            : Number(masterStartYmd.slice(8, 10));

        const weekdays =
          Array.isArray(rr.byWeekday) && rr.byWeekday.length
            ? rr.byWeekday.map((n) => +n).filter((n) => n >= 1 && n <= 7)
            : null;

      if (isAllDay) {
        const durationDays = Math.max(1, diffDaysYmd(masterStartYmd, masterEndYmd));

        let occYmd = masterStartYmd;

        while (true) {
          const occStartUtc = parseYmdToUtcDate(occYmd);
          if (occStartUtc >= rangeEnd) break;
          if (untilYmd && occYmd > untilYmd) break;

          const occEndYmd = addDaysYmd(occYmd, durationDays);
          const occStartAsDate = parseYmdToUtcDate(occYmd);
          const occEndAsDate = parseYmdToUtcDate(occEndYmd);

          if (occStartAsDate < rangeEnd && occEndAsDate > rangeStart) {
            const k = `${m.id}|${occYmd}`;
            const ov = overrideMap.get(k);

            if (ov) {
              itemsByCal[cid].push({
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
            } else if (!exSet.has(occYmd)) {
              itemsByCal[cid].push({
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
          }

          if (rr.frequency === "monthly") {
            occYmd = nextMonthlyYmdFromAnchor(occYmd, interval, targetDay);
          }
          else if (rr.frequency === "daily") {
            occYmd = addDaysYmd(occYmd, interval);
          } else {
            // weekly/biweekly
            const weekInterval = rr.frequency === "biweekly" ? 2 : interval;
            occYmd = addDaysYmd(occYmd, 7 * weekInterval);
          }
        }

        continue;
      }

      // TIMED (DST-sikker): iterer på Oslo-datoer + timeOfDay
      const timeOfDay = isTimeOfDay(rr.timeOfDay) ? rr.timeOfDay : hmOsloFromTs(m.starts_at);
      const durationMinutes =
        typeof rr.durationMinutes === "number" && Number.isFinite(rr.durationMinutes) && rr.durationMinutes > 0
          ? Math.round(rr.durationMinutes)
          : Math.max(1, Math.round((new Date(m.ends_at).getTime() - new Date(m.starts_at).getTime()) / 60000));

      let occYmd = ymdOsloFromTs(m.starts_at);

      while (true) {
        const occStart = osloLocalToUtc(occYmd, timeOfDay);
        const occEnd = new Date(occStart.getTime() + durationMinutes * 60000);

        if (occStart >= rangeEnd) break;
        if (untilYmd && occYmd > untilYmd) break;

        if (occStart < rangeEnd && occEnd > rangeStart) {
          const k = `${m.id}|${occYmd}`;
          const ov = overrideMap.get(k);

          if (ov) {
            itemsByCal[cid].push({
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
          } else if (!exSet.has(occYmd)) {
            itemsByCal[cid].push({
              id: `${m.id}_${occYmd}`,
              recurringEventId: m.id,
              summary: m.title ?? "",
              description: m.description ?? undefined,
              start: { dateTime: occStart.toISOString() },
              end: { dateTime: occEnd.toISOString() },
              allDay: false,
              calendarId: m.calendar_id,
              color: m.color ?? undefined,
              repeat_rule: rr,
            });
          }
        }

        if (rr.frequency === "monthly") {
          occYmd = nextMonthlyYmdFromAnchor(occYmd, interval, targetDay);
        }
        else if (rr.frequency === "daily") {
          occYmd = addDaysYmd(occYmd, interval);
        } else {
          // weekly/biweekly
          const weekInterval = rr.frequency === "biweekly" ? 2 : interval;
          occYmd = addDaysYmd(occYmd, 7 * weekInterval);
        }
      }
    }

    // sort per kalender
    for (const cid of calendarIds) {
      itemsByCal[cid].sort((a, b) => {
        const as = a.start?.dateTime
          ? new Date(a.start.dateTime).getTime()
          : parseYmdToUtcDate(a.start.date).getTime();
        const bs = b.start?.dateTime
          ? new Date(b.start.dateTime).getTime()
          : parseYmdToUtcDate(b.start.date).getTime();
        return as - bs;
      });
    }

    const payload = { itemsByCal };
    setCache(key, payload);
    return payload;
  })().finally(() => {
    deleteInflight(key);
  });

  setInflight(key, p);

  try {
    const payload = await p;
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "private, max-age=15", "X-Cache": "MISS" },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "Unknown error" }, { status: 400 });
  }
}
