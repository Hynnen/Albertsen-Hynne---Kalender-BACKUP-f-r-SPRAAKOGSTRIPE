// app/api/events/create/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { bumpUserVersion } from "@/lib/eventsListCache";
import { statusFromSupabaseError, normalizeSupabaseMessage } from "@/lib/supabaseError";
import { notifyCalendarEvent } from "@/lib/calendarNotif";
import { getSubStatus, isPaid } from "@/lib/subscription";


type RepeatFrequency = "daily" | "weekly" | "biweekly" | "monthly";
type RepeatRule = {
  frequency: RepeatFrequency;
  until: string | null;     // YYYY-MM-DD (Oslo)
  exdates: string[];        // YYYY-MM-DD (Oslo)
  tz?: "Europe/Oslo";

  // timed (kan fortsatt settes, men listMany kan også avlede)
  timeOfDay?: string;       // HH:mm
  durationMinutes?: number; // minutes

  // 1A / MVP ekstra
  interval?: number;        // default 1
  byWeekday?: number[];     // 1..7
  byMonthDay?: number;      // 1..31
};


type CreateEventInput = {
  calendarId: string; // calendars.id (uuid)
  summary?: string;
  description?: string;
  allDay?: boolean;
  startISO: string;
  endISO: string;
  repeat?: "" | RepeatFrequency;
  repeatUntil?: string;
  color?: string;

  // 1A / MVP (valgfritt)
  repeatInterval?: number;      // default 1
  repeatByWeekday?: number[];   // 1..7
  repeatByMonthDay?: number;    // 1..31
};


const OSLO_HM = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Oslo",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function ymd(s?: string | null) {
  if (!s) return null;
  const v = String(s).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

function isTimeOfDay(s: any): s is string {
  if (typeof s !== "string") return false;
  if (!/^\d{2}:\d{2}$/.test(s)) return false;
  const hh = +s.slice(0, 2);
  const mm = +s.slice(3, 5);
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
}

function hmOsloFromTs(ts: string) {
  const parts = OSLO_HM.formatToParts(new Date(ts));
  const h = parts.find((p) => p.type === "hour")?.value ?? "00";
  const m = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${h}:${m}`;
}

function clampInterval(n: any) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return undefined;
  return Math.floor(v);
}

function normalizeByWeekday(arr: any): number[] | undefined {
  if (!Array.isArray(arr)) return undefined;
  const xs = Array.from(
    new Set<number>(
      arr.map((n: unknown) => Number(n)).filter((n: number) => Number.isFinite(n) && n >= 1 && n <= 7)
    )
  ).sort((a, b) => a - b);
  return xs.length ? xs : undefined;
}

function normalizeByMonthDay(n: any) {
  const v = Number(n);
  if (!Number.isFinite(v) || v < 1 || v > 31) return undefined;
  return Math.floor(v);
}


export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
    error: userErr,
  } = await supabase.auth.getUser();

  if (userErr || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as CreateEventInput | null;

  if (!body?.calendarId) {
    return NextResponse.json({ error: "Missing calendarId" }, { status: 400 });
  }
  if (!body?.startISO || !body?.endISO) {
    return NextResponse.json({ error: "Missing startISO/endISO" }, { status: 400 });
  }

  const allDay = !!body.allDay;
  const repeat = body.repeat ? String(body.repeat) : "";
  const repeatUntil = ymd(body.repeatUntil);

  // Freemium: ingen gjentakende hendelser
  if (repeat) {
    const { data: membership } = await supabase
      .from("family_members")
      .select("family_id")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();
    if (membership?.family_id) {
      const subStatus = await getSubStatus(membership.family_id);
      if (!isPaid(subStatus)) {
        return NextResponse.json(
          { error: "Gjentakende hendelser krever betalt abonnement. Oppgrader for å bruke denne funksjonen.", freemium: true },
          { status: 403 }
        );
      }
    }
  }

  let repeat_rule: RepeatRule | null = null;

  if (repeat === "daily" || repeat === "weekly" || repeat === "biweekly" || repeat === "monthly") {
    const interval = clampInterval(body.repeatInterval);
    const byWeekday = normalizeByWeekday(body.repeatByWeekday);
    const byMonthDay = normalizeByMonthDay(body.repeatByMonthDay);

    const extra: Partial<RepeatRule> = {
      ...(interval ? { interval } : {}),
      ...(byWeekday ? { byWeekday } : {}),
      ...(byMonthDay ? { byMonthDay } : {}),
    };

    if (allDay) {
      repeat_rule = {
        frequency: repeat,
        until: repeatUntil,
        exdates: [],
        tz: "Europe/Oslo",
        ...extra,
      };
    } else {
      const durationMinutes = Math.max(
        1,
        Math.round((new Date(body.endISO).getTime() - new Date(body.startISO).getTime()) / 60000)
      );
      const timeOfDay = hmOsloFromTs(body.startISO);

      repeat_rule = {
        frequency: repeat,
        until: repeatUntil,
        exdates: [],
        tz: "Europe/Oslo",
        timeOfDay: isTimeOfDay(timeOfDay) ? timeOfDay : undefined,
        durationMinutes,
        ...extra,
      };
    }
  }


  // 1) Slå opp kalender (calendars.id finnes, calendars.calendar_id finnes IKKE)
  const { data: cal, error: calErr } = await supabase
  .from("calendars")
  .select("id, family_id")
  .eq("id", body.calendarId)
  .maybeSingle();

  if (calErr) {
    const msg = String(calErr.message ?? "");
    const isNoRow =
      msg.includes("Cannot coerce the result to a single JSON object") ||
      String((calErr as any).code ?? "") === "PGRST116";

    // Av sikkerhetshensyn: ikke skill mellom "finnes ikke" og "ikke tilgang"
    if (isNoRow) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    return NextResponse.json({ error: calErr.message }, { status: 400 });
  }

  if (!cal) {
    // 0 rows (enten finnes ikke eller RLS skjuler)
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }


  // 3) Insert event (created_by må være user.id pga RLS: created_by = auth.uid())
  const insertRow: any = {
    // ⚠️ Fjern denne hvis events ikke har family_id-kolonne
    family_id: cal.family_id,

    calendar_id: cal.id, // = calendars.id (uuid)
    title: (body.summary ?? "").trim(),
    description: body.description ?? null,
    starts_at: body.startISO,
    ends_at: body.endISO,
    all_day: allDay,
    color: body.color ?? null,
    repeat_rule,
    parent_event_id: null,
    original_date: null,
    created_by: user.id,
  };

  const { data, error } = await supabase
    .from("events")
    .insert(insertRow)
    .select("id")
    .single();

  if (error) {
    const status = statusFromSupabaseError(error, 400);
    const msg = normalizeSupabaseMessage(error);
    return NextResponse.json({ error: msg }, { status });
  }


  bumpUserVersion(user.id);

  // Varsle kalender-eier (og foreldre hvis barn) — await for å sikre at varselet sendes før funksjonen terminerer
  await notifyCalendarEvent({
    calendarId: body.calendarId,
    actorUserId: user.id,
    eventTitle: body.summary ?? "",
    action: "la til",
    eventStartISO: body.startISO,
  }).catch(() => {});

  return NextResponse.json({ ok: true, id: data?.id });
}
