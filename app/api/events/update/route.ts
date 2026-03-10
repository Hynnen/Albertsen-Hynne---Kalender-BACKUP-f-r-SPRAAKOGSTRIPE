// app/api/events/update/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { bumpUserVersion } from "@/lib/eventsListCache";
import { statusFromSupabaseError, normalizeSupabaseMessage } from "@/lib/supabaseError";
import { notifyCalendarEvent } from "@/lib/calendarNotif";
import { normalizeRepeatRuleV2 as normalizeRepeatRule } from "@/lib/recurrence";
import { computeCutUntilV2 as computeCutUntil, ymdOsloFromTs } from "@/lib/recurrence";



type RepeatFrequency = "daily" | "weekly" | "biweekly" | "monthly";

type RepeatRule = {
  frequency: RepeatFrequency;
  until: string | null; // YYYY-MM-DD (Oslo)
  exdates: string[];    // YYYY-MM-DD (Oslo)
  tz?: "Europe/Oslo";

  // timed
  timeOfDay?: string;       // HH:mm (timed)
  durationMinutes?: number; // timed

  // 1A / MVP
  interval?: number;        // default 1
  byWeekday?: number[];     // 1=Mon..7=Sun
  byMonthDay?: number;      // 1..31
};


type UpdateEventInput = {
  calendarId?: string;

  eventId?: string; // valgt event (kan være syntetisk)
  masterId?: string; // master-id når serie
  instanceDate?: string; // YYYY-MM-DD (Oslo)
  scope?: "single" | "series" | "future";
  id?: string; // fallback

  summary?: string;
  description?: string;

  allDay?: boolean;
  startISO?: string;
  endISO?: string;

  // NB:
  // - repeat === undefined => ikke rør repeat_rule
  // - repeat === ""        => skru av serie (repeat_rule = null)
  // - repeat === weekly/... => oppdater repeat_rule
  repeat?: "" | RepeatFrequency | string;
  repeatUntil?: string;

  color?: string;
};

const OSLO_HM = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Oslo",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function hmOsloFromTs(ts: string) {
  const parts = OSLO_HM.formatToParts(new Date(ts));
  const h = parts.find((p) => p.type === "hour")?.value ?? "00";
  const m = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${h}:${m}`;
}
function isTimeOfDay(s: any): s is string {
  if (typeof s !== "string") return false;
  if (!/^\d{2}:\d{2}$/.test(s)) return false;
  const hh = +s.slice(0, 2);
  const mm = +s.slice(3, 5);
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
}
function ymd(s?: string | null) {
  if (!s) return null;
  return String(s).slice(0, 10);
}
function parseYmdToUtcDate(ymdStr: string) {
  const [y, m, d] = ymdStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
}
function addDaysYmd(ymdStr: string, days: number) {
  const dt = parseYmdToUtcDate(ymdStr);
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

const OSLO_YMD = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Oslo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function prevMonthlyFromOcc(occYmd: string, monthsBack: number, targetDay: number) {
  const o = parseYmdToUtcDate(occYmd);
  const first = new Date(Date.UTC(o.getUTCFullYear(), o.getUTCMonth() - monthsBack, 1, 0, 0, 0, 0));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(Math.max(1, targetDay), lastDay));
  return first.toISOString().slice(0, 10);
}

function isRepeatFrequency(v: any): v is RepeatFrequency {
  return v === "daily" || v === "weekly" || v === "biweekly" || v === "monthly";
}

function buildRepeatRuleV2(args: {
  frequency: RepeatFrequency;
  until: string | null;
  exdates: string[];
  base?: RepeatRule | null;
  allDay: boolean;
  startISO: string;
  endISO: string;
}): RepeatRule {
  const tz: "Europe/Oslo" = "Europe/Oslo";
  const extra = {
    ...(typeof args.base?.interval === "number" && args.base.interval > 0 ? { interval: Math.floor(args.base.interval) } : {}),
    ...(typeof args.base?.byMonthDay === "number" && args.base.byMonthDay >= 1 && args.base.byMonthDay <= 31
      ? { byMonthDay: Math.floor(args.base.byMonthDay) }
      : {}),
    ...(Array.isArray(args.base?.byWeekday) && args.base.byWeekday.length
      ? { byWeekday: Array.from(new Set(args.base.byWeekday)).sort((a, b) => a - b) }
      : {}),
  };


  if (args.allDay) {
    return { frequency: args.frequency, until: args.until, exdates: args.exdates, tz, ...extra };
  }

  const timeOfDay =
    (args.base?.timeOfDay && isTimeOfDay(args.base.timeOfDay) ? args.base.timeOfDay : undefined) ??
    hmOsloFromTs(args.startISO);

  const durationMinutes =
    (typeof args.base?.durationMinutes === "number" &&
    Number.isFinite(args.base.durationMinutes) &&
    args.base.durationMinutes > 0
      ? Math.round(args.base.durationMinutes)
      : undefined) ??
    Math.max(1, Math.round((new Date(args.endISO).getTime() - new Date(args.startISO).getTime()) / 60000));

  return { frequency: args.frequency, until: args.until, exdates: args.exdates, tz, timeOfDay, durationMinutes, ...extra };
}

function makeRequestId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
function apiError(status: number, message: string, requestId: string, details?: any) {
  const supaMsg = String(details?.supabase ?? "");
  const isForbidden = /row level security|row-level security|rls|permission denied|not allowed/i.test(supaMsg);

  const finalStatus = isForbidden ? 403 : status;
  const finalMessage = isForbidden ? "Forbidden" : message;

  return NextResponse.json({ error: finalMessage, requestId, ...(details ? { details } : {}) }, { status: finalStatus });
}


export async function POST(req: Request) {
  const requestId = makeRequestId();

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return apiError(401, "Unauthorized", requestId);

  try {
    const body = (await req.json()) as UpdateEventInput;

    const {
      eventId,
      masterId,
      instanceDate,
      scope,
      id,
      calendarId,
      summary,
      description,
      allDay,
      startISO,
      endISO,
      repeat,
      repeatUntil,
      color,
    } = body;

    // ---------- SERIES (rediger master) ----------
    if (scope === "series") {
      const targetId = masterId || eventId || id;
      if (!targetId) return apiError(400, "Missing master id", requestId);

      const { data: master, error: readErr } = await supabase
        .from("events")
        .select("id, repeat_rule, starts_at, ends_at, all_day, calendar_id")
        .eq("id", targetId)
        .maybeSingle();

      if (readErr) return apiError(400, "Failed to read master", requestId, { supabase: readErr.message });
      if (!master) return apiError(403, "Forbidden", requestId);

      const existing = normalizeRepeatRule(master.repeat_rule);
      if (!existing && repeat !== undefined && repeat !== "") {
        return apiError(400, "Master has invalid repeat_rule", requestId);
      }


      // repeat-handling:
      // - repeat === undefined  -> ikke rør repeat_rule
      // - repeat === ""         -> sett repeat_rule = null
      // - repeat i weekly/...   -> bygg ny repeat_rule
      let repeat_rule_update: RepeatRule | null | undefined = undefined;

      if (repeat !== undefined) {
        if (repeat === "") {
          repeat_rule_update = null;
        } else if (isRepeatFrequency(repeat)) {
          repeat_rule_update = buildRepeatRuleV2({
            frequency: repeat,
            until: ymd(repeatUntil),
            exdates: existing?.exdates ?? [],
            base: existing,
            allDay: !!master.all_day,
            startISO: String(master.starts_at),
            endISO: String(master.ends_at),
          });
        } else {
          return apiError(400, "Invalid repeat value", requestId, { repeat });
        }
      }

      const updates: Record<string, any> = {
        ...(summary !== undefined ? { title: summary } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(color !== undefined ? { color: color ?? null } : {}),
        ...(calendarId ? { calendar_id: calendarId } : {}),
        ...(repeat_rule_update !== undefined ? { repeat_rule: repeat_rule_update } : {}),
      };

      const { error } = await supabase.from("events").update(updates).eq("id", targetId);
      if (error) {
        return apiError(
          statusFromSupabaseError(error, 400),
          normalizeSupabaseMessage(error) === "Forbidden" ? "Forbidden" : "Failed to ...",
          requestId,
          { supabase: error.message }
        );      
      }

      // Sync dinner plan if one is linked to this event
      if (targetId && (summary !== undefined || description !== undefined)) {
        const syncPlan: Record<string, any> = {};
        if (summary !== undefined) syncPlan.title = summary;
        if (description !== undefined) syncPlan.notes = description ?? null;
        await supabase.from("dinner_plans").update(syncPlan).eq("calendar_event_id", targetId);
      }

      bumpUserVersion(user.id);

      await notifyCalendarEvent({
        calendarId: calendarId || (master.calendar_id as string),
        actorUserId: user.id,
        eventTitle: summary ?? "",
        action: "endret",
        eventStartISO: startISO ?? String(master.starts_at),
      }).catch(() => {});

      return NextResponse.json({ ok: true, requestId });
    }

    // ---------- FUTURE (splitt fra og med instanceDate) ----------
    if (scope === "future") {
      const targetMasterId = masterId || eventId || id;
      const cut = ymd(instanceDate);

      if (!targetMasterId) return apiError(400, "Missing masterId for future edit", requestId);
      if (!cut) return apiError(400, "Missing instanceDate for future edit", requestId);
      if (!startISO || !endISO) return apiError(400, "Missing startISO/endISO for future edit", requestId);

      const { data: master, error: mErr } = await supabase
        .from("events")
        .select("id, family_id, calendar_id, title, description, starts_at, ends_at, all_day, color, repeat_rule")
        .eq("id", targetMasterId)
        .maybeSingle();

      if (mErr) return apiError(400, "Failed to read master", requestId, { supabase: mErr.message });
      if (!master) return apiError(403, "Forbidden", requestId);

      const masterRule = normalizeRepeatRule(master.repeat_rule);
      if (!masterRule) return apiError(400, "Master has no repeat_rule", requestId);

      const masterStartYmd = ymdOsloFromTs(String(master.starts_at));
      const oldUntil = computeCutUntil({ rr: masterRule, masterStartYmd, occYmd: cut });

      const oldEx = (masterRule.exdates ?? []).filter((d) => d < cut);
      const newEx = (masterRule.exdates ?? []).filter((d) => d >= cut);

      const oldRule: RepeatRule = { ...masterRule, until: oldUntil, exdates: oldEx };

      // Ny serie viderefører frekvens/until hvis repeat/repeatUntil ikke er sendt
      let newRule: RepeatRule | null;
      if (repeat === "") {
        newRule = null; // gjør framtid til ikke-repeterende
      } else {
        const freq: RepeatFrequency = isRepeatFrequency(repeat) ? repeat : masterRule.frequency;
        const until = ymd(repeatUntil) ?? masterRule.until;
        newRule = buildRepeatRuleV2({
          frequency: freq,
          until,
          exdates: newEx,
          base: masterRule,
          allDay: allDay !== undefined ? !!allDay : !!master.all_day,
          startISO,
          endISO,
        });
      }

      // shorten old master
      {
        const { error } = await supabase.from("events").update({ repeat_rule: oldRule }).eq("id", targetMasterId);
        if (error) {
          return apiError(
            statusFromSupabaseError(error, 400),
            normalizeSupabaseMessage(error) === "Forbidden" ? "Forbidden" : "Failed to ...",
            requestId,
            { supabase: error.message }
          );        
        }
      }

      // create new master
      const { data: newMaster, error: insErr } = await supabase
        .from("events")
        .insert({
          family_id: master.family_id,
          calendar_id: calendarId || master.calendar_id,
          title: summary ?? master.title,
          description: description ?? master.description ?? null,
          starts_at: startISO,
          ends_at: endISO,
          all_day: allDay !== undefined ? !!allDay : !!master.all_day,
          color: color ?? master.color ?? null,

          // KRITISK pga RLS events_insert:
          created_by: user.id,

          repeat_rule: newRule,
          parent_event_id: null,
          original_date: null,
        })
        .select("id")
        .maybeSingle();

      if (insErr) return apiError(400, "Failed to create new series master", requestId, { supabase: insErr.message });
       if (!newMaster) return apiError(403, "Forbidden", requestId);

      const newMasterId = newMaster.id as string;

      // move overrides >= cut (hvis dere ønsker å bevare endringer fremover)
      const { error: mvErr } = await supabase
        .from("events")
        .update({ parent_event_id: newMasterId })
        .eq("parent_event_id", targetMasterId)
        .gte("original_date", cut);

      if (mvErr) {
        console.error("[events/update] move overrides failed", { requestId, userId: user.id, mvErr: mvErr.message });
      }

      bumpUserVersion(user.id);

      await notifyCalendarEvent({
        calendarId: calendarId || (master.calendar_id as string),
        actorUserId: user.id,
        eventTitle: summary ?? (master.title as string) ?? "",
        action: "endret",
        eventStartISO: startISO ?? String(master.starts_at),
      }).catch(() => {});

      return NextResponse.json({ ok: true, requestId, oldMasterId: targetMasterId, newMasterId });
    }

    // ---------- SINGLE (kun denne forekomsten) ----------
    if (scope === "single") {
      const occ = ymd(instanceDate);
      if (!occ) return apiError(400, "Missing instanceDate for single edit", requestId);

      if (!startISO || !endISO) {
          return apiError(400, "Missing startISO/endISO for single edit", requestId);
        }
      let targetMasterId: string | null = masterId || null;

      // fallback: derive master fra eventId/id (støtter "master_uuid_YYYY-MM-DD")
      if (!targetMasterId) {
        const raw = String(eventId || id || "");
        const maybeId = raw.includes("_") ? raw.split("_")[0] : raw;

        const { data: row, error: rowErr } = await supabase
          .from("events")
          .select("id,parent_event_id")
          .eq("id", maybeId)
          .maybeSingle();

        if (rowErr) return apiError(400, "Failed to resolve masterId", requestId, { supabase: rowErr.message });
        if (!row) return apiError(403, "Forbidden", requestId);
        targetMasterId = (row.parent_event_id as string) ?? (row.id as string);
      }

      if (!targetMasterId) return apiError(400, "Missing masterId for single edit", requestId);

      const { data: master, error: mErr } = await supabase
        .from("events")
        .select("id, family_id, calendar_id, repeat_rule, all_day, title, description, color, starts_at, ends_at")
        .eq("id", targetMasterId)
        .maybeSingle();

      if (mErr) return apiError(400, "Failed to read master", requestId, { supabase: mErr.message });
      if (!master) return apiError(403, "Forbidden", requestId);

      const rr = normalizeRepeatRule(master.repeat_rule);
      if (!rr) return apiError(400, "Master has no repeat_rule", requestId);

      // 1) legg til exdate
      const nextEx = rr.exdates.includes(occ) ? rr.exdates : [...rr.exdates, occ].sort();
      const nextRule: RepeatRule = { ...rr, exdates: nextEx };

      const { error: upMasterErr } = await supabase
        .from("events")
        .update({ repeat_rule: nextRule })
        .eq("id", targetMasterId);

      if (upMasterErr) {
        return apiError(400, "Failed to update master repeat_rule", requestId, { supabase: upMasterErr.message });
      }

      // 2) upsert override (repeat_rule = null)
      const override: any = {
        family_id: master.family_id,
        calendar_id: calendarId || master.calendar_id,
        parent_event_id: targetMasterId,
        original_date: occ,
        title: summary ?? master.title,
        description: description ?? master.description ?? null,
        all_day: allDay !== undefined ? !!allDay : !!master.all_day,
        color: color ?? master.color ?? null,

        // KRITISK pga RLS events_insert:
        created_by: user.id,

        ...(startISO && endISO ? { starts_at: startISO, ends_at: endISO } : {}),
        repeat_rule: null,
      };

      const { error: upsertErr } = await supabase
        .from("events")
        .upsert(override, { onConflict: "parent_event_id,original_date" });

      if (upsertErr) return apiError(400, "Failed to upsert override", requestId, { supabase: upsertErr.message });

      bumpUserVersion(user.id);

      await notifyCalendarEvent({
        calendarId: calendarId || (master.calendar_id as string),
        actorUserId: user.id,
        eventTitle: summary ?? (master.title as string) ?? "",
        action: "endret",
        eventStartISO: startISO ?? String(master.starts_at),
      }).catch(() => {});

      return NextResponse.json({ ok: true, requestId });
    }

    // ---------- Fallback: vanlig update på DB-id ----------
    const targetId = eventId || id;
    if (!targetId) return apiError(400, "Missing eventId/id", requestId);

    // For heldagseventer: sørg for at ends_at > starts_at (standard konvensjon: neste dag midnight)
    let safeEndISO = endISO;
    if (allDay && startISO && endISO && endISO <= startISO) {
      const [ey, em, ed] = startISO.slice(0, 10).split("-").map(Number);
      const nextDay = new Date(Date.UTC(ey, em - 1, ed + 1));
      const nextDateStr = nextDay.toISOString().slice(0, 10);
      safeEndISO = `${nextDateStr}T00:00:00+01:00`;
    }

    // Bygg repeat_rule hvis enkelt-hendelse skal gjøres gjentakende
    let repeat_rule_update: RepeatRule | null | undefined = undefined;
    if (repeat !== undefined) {
      if (repeat === "") {
        repeat_rule_update = null;
      } else if (isRepeatFrequency(repeat)) {
        if (!startISO || !safeEndISO) return apiError(400, "Missing startISO/endISO for repeat", requestId);
        repeat_rule_update = buildRepeatRuleV2({
          frequency: repeat,
          until: ymd(repeatUntil),
          exdates: [],
          base: null,
          allDay: !!allDay,
          startISO,
          endISO: safeEndISO,
        });
      } else {
        return apiError(400, "Invalid repeat value", requestId, { repeat });
      }
    }

    const updates: Record<string, any> = {
      ...(summary !== undefined ? { title: summary } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(allDay !== undefined ? { all_day: !!allDay } : {}),
      ...(color !== undefined ? { color: color ?? null } : {}),
      ...(calendarId ? { calendar_id: calendarId } : {}),
      ...(startISO && safeEndISO ? { starts_at: startISO, ends_at: safeEndISO } : {}),
      ...(repeat_rule_update !== undefined ? { repeat_rule: repeat_rule_update } : {}),
    };

    const { error } = await supabase.from("events").update(updates).eq("id", targetId);
    if (error) {
      return apiError(
        statusFromSupabaseError(error, 400),
        normalizeSupabaseMessage(error) === "Forbidden" ? "Forbidden" : "Failed to ...",
        requestId,
        { supabase: error.message }
      );
    }

    // Sync dinner plan if one is linked to this event
    if (summary !== undefined || description !== undefined) {
      const syncPlan: Record<string, any> = {};
      if (summary !== undefined) syncPlan.title = summary;
      if (description !== undefined) syncPlan.notes = description ?? null;
      await supabase.from("dinner_plans").update(syncPlan).eq("calendar_event_id", targetId);
    }

    bumpUserVersion(user.id);

    // Varsle kalender-eier — hent calendar_id fra event om det ikke er sendt med i body
    const notifCalId = calendarId || await supabase
      .from("events").select("calendar_id, title, starts_at").eq("id", targetId).maybeSingle()
      .then(({ data: ev }) => ev ? { id: ev.calendar_id as string, title: ev.title as string, starts_at: ev.starts_at as string } : null)
      .catch(() => null);
    if (notifCalId) {
      const resolvedCalId = typeof notifCalId === "string" ? notifCalId : notifCalId.id;
      const resolvedTitle = typeof notifCalId === "string" ? (summary ?? "") : (summary ?? notifCalId.title ?? "");
      const resolvedStart = typeof notifCalId === "string" ? startISO : (startISO ?? notifCalId.starts_at);
      await notifyCalendarEvent({ calendarId: resolvedCalId, actorUserId: user.id, eventTitle: resolvedTitle, action: "endret", eventStartISO: resolvedStart }).catch(() => {});
    }

    return NextResponse.json({ ok: true, requestId });
  } catch (err: any) {
    console.error("[events/update] unhandled", { requestId, err: err?.message ?? err });
    return apiError(500, "Internal error", requestId);
  }
}
