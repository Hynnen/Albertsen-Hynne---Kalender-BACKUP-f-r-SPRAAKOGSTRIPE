// lib/recurrence.ts
import { Temporal } from "@js-temporal/polyfill";

export type DbEventRow = {
  id: string;
  calendar_id: string | null;
  family_id: string | null;
  title: string;
  description: string | null;
  starts_at: string; // ISO from Postgres timestamptz
  ends_at: string;   // ISO from Postgres timestamptz
  all_day: boolean;
  created_by: string | null;
  color: string | null;
  repeat_rule: any | null; // jsonb
  parent_event_id: string | null;
  original_date: string | null; // "YYYY-MM-DD" (date)
};

type Frequency = "daily" | "weekly" | "monthly";

export type NormalizedRepeatRule = {
  tz: string; // "Europe/Oslo"
  freq: Frequency;
  interval: number;      // default 1
  until?: string;        // "YYYY-MM-DD" inclusive (Oslo-date)
  exdates: Set<string>;  // Oslo-datoer
  byWeekday?: number[];  // 1=Mon..7=Sun
  byMonthDay?: number;   // 1..31
};

export type RepeatFrequencyV2 = "daily" | "weekly" | "biweekly" | "monthly";

export type RepeatRuleV2 = {
  frequency: RepeatFrequencyV2;
  until: string | null;     // YYYY-MM-DD
  exdates: string[];        // YYYY-MM-DD
  tz?: "Europe/Oslo";

  // timed
  timeOfDay?: string;       // HH:mm
  durationMinutes?: number; // >0

  // 1A / MVP
  interval?: number;        // >0
  byWeekday?: number[];     // 1..7
  byMonthDay?: number;      // 1..31
};

function ymdOrNull(v: any): string | null {
  if (v == null) return null;
  const s = String(v).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

function hmOrUndefined(v: any): string | undefined {
  if (typeof v !== "string") return undefined;
  if (!/^\d{2}:\d{2}$/.test(v)) return undefined;
  const hh = Number(v.slice(0, 2));
  const mm = Number(v.slice(3, 5));
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return undefined;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return undefined;
  return v;
}

function clampPosInt(v: any): number | undefined {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.floor(n);
}

function normByWeekday(v: any): number[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const xs = Array.from(
    new Set<number>(
      v.map((n: unknown) => Number(n)).filter((n: number) => Number.isFinite(n) && n >= 1 && n <= 7)
    )
  ).sort((a, b) => a - b);
  return xs.length ? xs : undefined;
}

function normByMonthDay(v: any): number | undefined {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 1 || n > 31) return undefined;
  return Math.floor(n);
}

export function normalizeRepeatRuleV2(input: any): RepeatRuleV2 | null {
  if (!input) return null;

  const fRaw = String(input.frequency ?? input.freq ?? "").toLowerCase();
  const frequency: RepeatFrequencyV2 =
    fRaw === "daily" || fRaw === "weekly" || fRaw === "biweekly" || fRaw === "monthly"
      ? (fRaw as RepeatFrequencyV2)
      : null as any;

  if (!frequency) return null;

  const until = ymdOrNull(input.until);
  const rawEx: unknown[] = Array.isArray(input.exdates) ? input.exdates : [];
  const exdates = Array.from(
    new Set(
      rawEx
        .map((d) => String(d).slice(0, 10))
        .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s))
    )
  ).sort();

  const tz: "Europe/Oslo" = "Europe/Oslo";

  const interval = clampPosInt(input.interval);
  const byWeekday = normByWeekday(input.byWeekday);
  const byMonthDay = normByMonthDay(input.byMonthDay);

  const timeOfDay = hmOrUndefined(input.timeOfDay);
  const durationMinutes = clampPosInt(input.durationMinutes);

  const base: RepeatRuleV2 = {
    frequency,
    until,
    exdates,
    tz,
    ...(interval ? { interval } : {}),
    ...(byWeekday ? { byWeekday } : {}),
    ...(byMonthDay ? { byMonthDay } : {}),
  };

  // timed extras (kun hvis begge er gyldige)
  if (timeOfDay && durationMinutes) {
    return { ...base, timeOfDay, durationMinutes };
  }
  return base;
}

const OSLO_YMD = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Oslo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function ymdOsloFromTs(ts: string) {
  const parts = OSLO_YMD.formatToParts(new Date(ts));
  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function parseYmdToUtcDate(ymd: string) {
  const [y, m, d] = ymd.split("-").map((n) => Number(n));
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
}

function addDaysYmd(ymd: string, days: number) {
  const dt = parseYmdToUtcDate(ymd);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function diffDaysYmd(startYmd: string, endYmd: string) {
  return Math.floor((parseYmdToUtcDate(endYmd).getTime() - parseYmdToUtcDate(startYmd).getTime()) / 86400000);
}

function dow1to7(ymdStr: string) {
  const d = parseYmdToUtcDate(ymdStr);
  const u = d.getUTCDay(); // 0=Sun..6=Sat
  return u === 0 ? 7 : u;  // 1=Mon..7=Sun
}

function startOfWeekMondayYmd(ymdStr: string) {
  return addDaysYmd(ymdStr, -(dow1to7(ymdStr) - 1));
}

function prevMonthlyFromOcc(occYmd: string, monthsBack: number, targetDay: number) {
  const o = parseYmdToUtcDate(occYmd);
  const first = new Date(Date.UTC(o.getUTCFullYear(), o.getUTCMonth() - monthsBack, 1, 0, 0, 0, 0));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(Math.max(1, targetDay), lastDay));
  return first.toISOString().slice(0, 10);
}

function prevWeeklyOccurrence(opts: {
  occYmd: string;
  masterStartYmd: string;
  intervalWeeks: number;
  weekdays: number[];
}): string | null {
  const { occYmd, masterStartYmd, intervalWeeks, weekdays } = opts;

  const startWeek = startOfWeekMondayYmd(masterStartYmd);
  const occWeek = startOfWeekMondayYmd(occYmd);

  const weekIndex = (weekStartYmd: string) => diffDaysYmd(startWeek, weekStartYmd) / 7;
  const isActiveWeek = (weekStartYmd: string) => {
    const idx = weekIndex(weekStartYmd);
    return idx >= 0 && Number.isInteger(idx) && idx % intervalWeeks === 0;
  };

  const pickPrevInWeek = (weekStartYmd: string): string | null => {
    if (!isActiveWeek(weekStartYmd)) return null;
    let best: string | null = null;
    for (const wd of weekdays) {
      const d = addDaysYmd(weekStartYmd, wd - 1);
      if (d < occYmd && d >= masterStartYmd) best = d;
    }
    return best;
  };

  const sameWeekPrev = pickPrevInWeek(occWeek);
  if (sameWeekPrev) return sameWeekPrev;

  const prevActiveWeek = addDaysYmd(occWeek, -7 * intervalWeeks);
  return pickPrevInWeek(prevActiveWeek);
}

export function computeCutUntilV2(opts: { rr: RepeatRuleV2; masterStartYmd: string; occYmd: string }) {
  const interval = typeof opts.rr.interval === "number" && opts.rr.interval > 0 ? Math.floor(opts.rr.interval) : 1;

  if (opts.rr.frequency === "daily") {
    return addDaysYmd(opts.occYmd, -interval);
  }

  if (opts.rr.frequency === "monthly") {
    const targetDay =
      typeof opts.rr.byMonthDay === "number" && opts.rr.byMonthDay >= 1 && opts.rr.byMonthDay <= 31
        ? Math.floor(opts.rr.byMonthDay)
        : Number(opts.masterStartYmd.slice(8, 10));
    return prevMonthlyFromOcc(opts.occYmd, interval, targetDay);
  }

  const intervalWeeks = (opts.rr.frequency === "biweekly" ? 2 : 1) * interval;
  const weekdays =
    Array.isArray(opts.rr.byWeekday) && opts.rr.byWeekday.length
      ? opts.rr.byWeekday.slice().sort((a, b) => a - b)
      : [dow1to7(opts.masterStartYmd)];

  const prev = prevWeeklyOccurrence({
    occYmd: opts.occYmd,
    masterStartYmd: opts.masterStartYmd,
    intervalWeeks,
    weekdays,
  });

  return prev ?? addDaysYmd(opts.occYmd, -1);
}


export type EventInstance = {
  instanceKey: string;         // stable key for UI/caching
  seriesId?: string;           // master id if recurring
  instanceDateOslo: string;    // "YYYY-MM-DD" Oslo date
  source: DbEventRow;          // master or override row
  startsAtUtc: string;         // ISO
  endsAtUtc: string;           // ISO
  allDay: boolean;
  isOverride: boolean;
};

const OSLO_TZ = "Europe/Oslo";

function toInstant(iso: string): Temporal.Instant {
  // Postgres timestamptz ISO -> Instant
  return Temporal.Instant.from(new Date(iso).toISOString());
}

function osloDateFromInstant(inst: Temporal.Instant, tz = OSLO_TZ): string {
  return inst.toZonedDateTimeISO(tz).toPlainDate().toString(); // "YYYY-MM-DD"
}

function osloTimeHMFromInstant(inst: Temporal.Instant, tz = OSLO_TZ): string {
  const t = inst.toZonedDateTimeISO(tz).toPlainTime();
  const hh = String(t.hour).padStart(2, "0");
  const mm = String(t.minute).padStart(2, "0");
  return `${hh}:${mm}`;
}

function minutesBetween(a: Temporal.Instant, b: Temporal.Instant): number {
  // b - a in minutes (rounded to whole minutes)
  const ms = b.epochMilliseconds - a.epochMilliseconds;
  return Math.round(ms / 60000);
}

function daysBetweenOsloDates(startYmd: string, endYmd: string): number {
  const a = Temporal.PlainDate.from(startYmd);
  const b = Temporal.PlainDate.from(endYmd);
  return b.since(a).days;
}

function zdtFromOslo(dateYmd: string, timeHM: string, tz = OSLO_TZ): Temporal.ZonedDateTime {
  // "YYYY-MM-DD" + "HH:mm" in Oslo -> ZonedDateTime
  return Temporal.ZonedDateTime.from(`${dateYmd}T${timeHM}:00[${tz}]`);
}

function clampUntil(windowTo: string, until?: string): string {
  if (!until) return windowTo;
  const a = Temporal.PlainDate.from(windowTo);
  const b = Temporal.PlainDate.from(until);
  return Temporal.PlainDate.compare(a, b) <= 0 ? windowTo : until;
}

function normalizeRepeatRule(raw: any): NormalizedRepeatRule | null {
  if (!raw) return null;

  const tz = (raw.tz ?? OSLO_TZ) as string;
  const ex = Array.isArray(raw.exdates) ? raw.exdates : [];
  const until = raw.until ? String(raw.until) : undefined;

  // Dere bruker "frequency" nå:
  const f = String(raw.frequency ?? raw.freq ?? "").toLowerCase();

  // biweekly støttes som enten frequency="biweekly" eller weekly+interval=2
  let freq: Frequency;
  let interval = Number(raw.interval ?? 1);

  if (f === "biweekly") {
    freq = "weekly";
    interval = 2;
  } else if (f === "daily" || f === "weekly" || f === "monthly") {
    freq = f as Frequency;
  } else {
    return null; // ukjent frekvens
  }

  const byWeekday = Array.isArray(raw.byWeekday)
    ? raw.byWeekday.map((n: any) => Number(n)).filter((n: number) => n >= 1 && n <= 7)
    : undefined;

  const byMonthDay = raw.byMonthDay != null ? Number(raw.byMonthDay) : undefined;

  return {
    tz,
    freq,
    interval: Number.isFinite(interval) && interval > 0 ? interval : 1,
    until,
    exdates: new Set(ex.map(String)),
    ...(byWeekday?.length ? { byWeekday } : {}),
    ...(Number.isFinite(byMonthDay) ? { byMonthDay } : {}),
  };
}

// ---------- date generators (Oslo dates as PlainDate strings) ----------

function weekday1to7(dateYmd: string): number {
  // Temporal: Monday=1..Sunday=7
  return Temporal.PlainDate.from(dateYmd).dayOfWeek;
}

function genDaily(startYmd: string, interval: number, fromYmd: string, toYmd: string): string[] {
  const start = Temporal.PlainDate.from(startYmd);
  let cur = Temporal.PlainDate.from(fromYmd);

  // align to series: find k such that start + k*interval >= from
  const diff = cur.since(start).days;
  let k = diff <= 0 ? 0 : Math.ceil(diff / interval);
  cur = start.add({ days: k * interval });

  const to = Temporal.PlainDate.from(toYmd);
  const out: string[] = [];
  while (Temporal.PlainDate.compare(cur, to) <= 0) {
    out.push(cur.toString());
    cur = cur.add({ days: interval });
  }
  return out;
}

function startOfWeekMonday(dateYmd: string): Temporal.PlainDate {
  const d = Temporal.PlainDate.from(dateYmd);
  return d.subtract({ days: d.dayOfWeek - 1 });
}

function genWeekly(
  startYmd: string,
  interval: number,
  weekdays: number[],
  fromYmd: string,
  toYmd: string
): string[] {
  const start = Temporal.PlainDate.from(startYmd);
  const from = Temporal.PlainDate.from(fromYmd);
  const to = Temporal.PlainDate.from(toYmd);

  const startWeek = startOfWeekMonday(startYmd); // week anchor
  let week = startOfWeekMonday(fromYmd);

  // align weeks to series interval based on week distance from startWeek
  const weekDiffDays = week.since(startWeek).days;
  const weekDiff = Math.floor(weekDiffDays / 7);
  const k = weekDiff <= 0 ? 0 : Math.ceil(weekDiff / interval);
  week = startWeek.add({ days: k * interval * 7 });

  const out: string[] = [];
  while (Temporal.PlainDate.compare(week, to) <= 0) {
    for (const wd of weekdays) {
      const d = week.add({ days: wd - 1 });
      if (Temporal.PlainDate.compare(d, from) >= 0 && Temporal.PlainDate.compare(d, to) <= 0) {
        // ensure not before series start
        if (Temporal.PlainDate.compare(d, start) >= 0) out.push(d.toString());
      }
    }
    week = week.add({ days: interval * 7 });
  }

  // stable order
  out.sort();
  return out;
}

function lastDayOfMonth(year: number, month: number): number {
  const firstNext = Temporal.PlainDate.from({ year, month, day: 1 }).add({ months: 1 });
  const last = firstNext.subtract({ days: 1 });
  return last.day;
}

function genMonthly(
  startYmd: string,
  interval: number,
  targetDay: number,
  fromYmd: string,
  toYmd: string
): string[] {
  const start = Temporal.PlainDate.from(startYmd);
  const from = Temporal.PlainDate.from(fromYmd);
  const to = Temporal.PlainDate.from(toYmd);

  // align to month grid relative to start month
  const startMonthIndex = start.year * 12 + (start.month - 1);
  const fromMonthIndex = from.year * 12 + (from.month - 1);

  const monthDiff = fromMonthIndex - startMonthIndex;
  const k = monthDiff <= 0 ? 0 : Math.ceil(monthDiff / interval);

  let cur = Temporal.PlainDate.from({ year: start.year, month: start.month, day: 1 }).add({
    months: k * interval,
  });

  const out: string[] = [];
  while (Temporal.PlainDate.compare(cur, Temporal.PlainDate.from({ year: to.year, month: to.month, day: 1 })) <= 0) {
    const y = cur.year;
    const m = cur.month;
    const dom = Math.max(1, Math.min(targetDay, lastDayOfMonth(y, m)));
    const d = Temporal.PlainDate.from({ year: y, month: m, day: dom });

    if (Temporal.PlainDate.compare(d, from) >= 0 && Temporal.PlainDate.compare(d, to) <= 0) {
      if (Temporal.PlainDate.compare(d, start) >= 0) out.push(d.toString());
    }

    cur = cur.add({ months: interval });
  }

  return out;
}

function expandDates(
  anchorYmd: string,
  rule: NormalizedRepeatRule,
  windowFromYmd: string,
  windowToYmd: string
): string[] {
  const effectiveTo = clampUntil(windowToYmd, rule.until);
  if (Temporal.PlainDate.compare(Temporal.PlainDate.from(windowFromYmd), Temporal.PlainDate.from(effectiveTo)) > 0) {
    return [];
  }

  if (rule.freq === "daily") {
    return genDaily(anchorYmd, rule.interval, windowFromYmd, effectiveTo);
  }

  if (rule.freq === "weekly") {
    const weekdays = rule.byWeekday?.length ? rule.byWeekday : [weekday1to7(anchorYmd)];
    return genWeekly(anchorYmd, rule.interval, weekdays, windowFromYmd, effectiveTo);
  }

  // monthly
  const target = rule.byMonthDay ?? Temporal.PlainDate.from(anchorYmd).day;
  return genMonthly(anchorYmd, rule.interval, target, windowFromYmd, effectiveTo);
}

// ---------- main expansion ----------

export function expandRecurringForWindow(opts: {
  masters: DbEventRow[];        // parent_event_id = null
  overrides: DbEventRow[];      // parent_event_id != null
  windowFromUtc: string;        // ISO
  windowToUtc: string;          // ISO
  tz?: string;                  // default Europe/Oslo
}): EventInstance[] {
  const tz = opts.tz ?? OSLO_TZ;

  const fromInst = toInstant(opts.windowFromUtc);
  const toInst = toInstant(opts.windowToUtc);

  // Oslo dates defining the window (inclusive)
  const windowFromYmd = osloDateFromInstant(fromInst, tz);
  const windowToYmd = osloDateFromInstant(toInst, tz);

  // index overrides by (parent_id, original_date)
  const overridesByParent = new Map<string, Map<string, DbEventRow>>();
  for (const ov of opts.overrides) {
    if (!ov.parent_event_id || !ov.original_date) continue;
    let m = overridesByParent.get(ov.parent_event_id);
    if (!m) {
      m = new Map();
      overridesByParent.set(ov.parent_event_id, m);
    }
    m.set(ov.original_date, ov);
  }

  const out: EventInstance[] = [];

  for (const master of opts.masters) {
    const rule = normalizeRepeatRule(master.repeat_rule);
    if (!rule) {
      // single event: include if overlaps window in UTC
      const s = toInstant(master.starts_at);
      const e = toInstant(master.ends_at);
      if (e.epochMilliseconds > fromInst.epochMilliseconds && s.epochMilliseconds < toInst.epochMilliseconds) {
        out.push({
          instanceKey: master.id,
          instanceDateOslo: osloDateFromInstant(s, tz),
          source: master,
          startsAtUtc: s.toString(),
          endsAtUtc: e.toString(),
          allDay: master.all_day,
          isOverride: false,
        });
      }
      continue;
    }

    // recurring master
    const sInst = toInstant(master.starts_at);
    const eInst = toInstant(master.ends_at);

    const anchorDate = osloDateFromInstant(sInst, tz);

    // derive duration
    const durationMinutes = minutesBetween(sInst, eInst);
    const startTimeHM = osloTimeHMFromInstant(sInst, tz);

    // for all-day: duration as whole days in Oslo dates
    const endLocalDate = osloDateFromInstant(eInst, tz);
    const durationDays = Math.max(1, daysBetweenOsloDates(anchorDate, endLocalDate));

    const dates = expandDates(anchorDate, rule, windowFromYmd, windowToYmd);
    const ovMap = overridesByParent.get(master.id) ?? new Map<string, DbEventRow>();

    for (const d of dates) {
      if (rule.exdates.has(d)) continue;

      const override = ovMap.get(d);
      if (override) {
        // use override’s stored timestamps
        const os = toInstant(override.starts_at);
        const oe = toInstant(override.ends_at);
        out.push({
          instanceKey: `${master.id}:${d}`,
          seriesId: master.id,
          instanceDateOslo: d,
          source: override,
          startsAtUtc: os.toString(),
          endsAtUtc: oe.toString(),
          allDay: override.all_day,
          isOverride: true,
        });
        continue;
      }

      if (master.all_day) {
        const zStart = zdtFromOslo(d, "00:00", tz);
        const zEnd = zStart.add({ days: durationDays });
        out.push({
          instanceKey: `${master.id}:${d}`,
          seriesId: master.id,
          instanceDateOslo: d,
          source: master,
          startsAtUtc: zStart.toInstant().toString(),
          endsAtUtc: zEnd.toInstant().toString(),
          allDay: true,
          isOverride: false,
        });
      } else {
        const zStart = zdtFromOslo(d, startTimeHM, tz);
        const zEnd = zStart.add({ minutes: durationMinutes });
        out.push({
          instanceKey: `${master.id}:${d}`,
          seriesId: master.id,
          instanceDateOslo: d,
          source: master,
          startsAtUtc: zStart.toInstant().toString(),
          endsAtUtc: zEnd.toInstant().toString(),
          allDay: false,
          isOverride: false,
        });
      }
    }
  }

  // sort by start time
  out.sort((a, b) => (a.startsAtUtc < b.startsAtUtc ? -1 : a.startsAtUtc > b.startsAtUtc ? 1 : 0));
  return out;
}