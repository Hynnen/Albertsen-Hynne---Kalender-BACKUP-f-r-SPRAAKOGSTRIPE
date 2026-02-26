// app/api/events/delete/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { bumpUserVersion } from "@/lib/eventsListCache";
import { statusFromSupabaseError, normalizeSupabaseMessage } from "@/lib/supabaseError";
import { normalizeRepeatRuleV2 as normalizeRepeatRule } from "@/lib/recurrence";
import { computeCutUntilV2 as computeCutUntil, ymdOsloFromTs } from "@/lib/recurrence";

type RepeatFrequency = "daily" | "weekly" | "biweekly" | "monthly";
type RepeatRule = {
  frequency: RepeatFrequency;
  until: string | null; // YYYY-MM-DD (Oslo)
  exdates: string[];    // YYYY-MM-DD (Oslo)
  tz?: "Europe/Oslo";
  timeOfDay?: string;
  durationMinutes?: number;

  interval?: number;    // default 1
  byMonthDay?: number;  // 1..31
  byWeekday?: number[]; // (valgfritt senere)
};


type DeleteEventInput = {
  scope?: "single" | "future" | "series";

  // non-recurring
  eventId?: string;

  // recurring
  masterId?: string;
  instanceDate?: string; // YYYY-MM-DD

  // fallback
  id?: string;
};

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

function ymd(s?: string | null) {
  if (!s) return null;
  const v = String(s).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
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

function startOfWeekMondayYmd(ymdStr: string) {
  return addDaysYmd(ymdStr, -(dow1to7(ymdStr) - 1));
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


/**
 * Finn forrige forekomst (< occYmd) for weekly/biweekly, også når rr.byWeekday har flere dager.
 * Returnerer null hvis occ er første forekomst i serien.
 */
function prevWeeklyOccurrence(opts: {
  occYmd: string;
  masterStartYmd: string;
  intervalWeeks: number;   // 1,2,3... (biweekly = 2, eller weekly+interval)
  weekdays: number[];      // 1..7 (Mon..Sun) sortert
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

  // 1) først prøv samme uke (f.eks. hvis serien er man+ons og du sletter ons -> forrige blir man)
  const sameWeekPrev = pickPrevInWeek(occWeek);
  if (sameWeekPrev) return sameWeekPrev;

  // 2) ellers: forrige aktive uke (hopper intervalWeeks uker tilbake)
  const prevActiveWeek = addDaysYmd(occWeek, -7 * intervalWeeks);
  const prev = pickPrevInWeek(prevActiveWeek);
  return prev ?? null;
}

function looksLikeUuid(v: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
}

/**
 * UI kan sende:
 * - masterId direkte
 * - eventId som faktisk er master uuid
 * - eventId som er syntetisk: `${masterId}_${YYYY-MM-DD}`
 */
async function resolveMasterId(supabase: any, input: { masterId?: string; eventId?: string; id?: string }) {
  if (input.masterId && looksLikeUuid(input.masterId)) return input.masterId;

  const raw = String(input.eventId || input.id || "");
  if (!raw) return null;

  // syntetisk id
  const maybe = raw.includes("_") ? raw.split("_")[0] : raw;
  if (!looksLikeUuid(maybe)) return null;

  // sjekk om dette er override (parent_event_id != null) eller master (parent_event_id null)
  const { data, error } = await supabase
    .from("events")
    .select("id,parent_event_id")
    .eq("id", maybe)
    .maybeSingle();

  if (error || !data) return maybe; // fallback: anta at maybe er master
  return (data.parent_event_id as string) ?? (data.id as string);
}

export async function POST(req: Request) {
  const requestId = makeRequestId();

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return apiError(401, "Unauthorized", requestId);

  try {
    const body = (await req.json().catch(() => null)) as DeleteEventInput | null;
    if (!body) return apiError(400, "Missing body", requestId);

    const scope = body.scope ?? "single";

    // ---------- Non-recurring: direkte delete ----------
    // Hvis klienten sender eventId og vi IKKE har scope-series/future/single på serie,
    // så kan vi forsøke delete direkte. Hvis den feiler (pga syntetisk id), faller vi videre.
    // ---------- Non-recurring / override: direkte delete (TRYGG) ----------
    if (body.eventId && scope === "single" && !body.masterId && looksLikeUuid(body.eventId)) {
      // Sjekk hva dette faktisk er før vi sletter:
      const { data: row, error: readErr } = await supabase
        .from("events")
        .select("id, parent_event_id, repeat_rule")
        .eq("id", body.eventId)
        .maybeSingle();

      // Hvis vi ikke får lest den, fall tilbake til recurring-logikk
      if (!readErr && row) {
        const isOverride = !!row.parent_event_id;
        const isNonRecurring = !row.repeat_rule && !row.parent_event_id;

        if (isOverride || isNonRecurring) {
          const { error: delErr } = await supabase.from("events").delete().eq("id", body.eventId);
          if (!delErr) {
            bumpUserVersion(user.id);
            return NextResponse.json({ ok: true, requestId });
          }
        }
        // Hvis det er en master med repeat_rule, fall videre til recurring-logikk (ikke slett her!)
      }
    }


    const masterId = await resolveMasterId(supabase, { masterId: body.masterId, eventId: body.eventId, id: body.id });
    if (!masterId) return apiError(400, "Missing masterId", requestId);

    // les master repeat_rule
    const { data: master, error: mErr } = await supabase
      .from("events")
      .select("id, repeat_rule, starts_at")
      .eq("id", masterId)
      .maybeSingle();

    if (mErr) return apiError(400, "Failed to read master", requestId, { supabase: mErr.message });
    if (!master) return apiError(403, "Forbidden", requestId);

    const rr = normalizeRepeatRule(master.repeat_rule);
    if (!rr) {
      // Ikke repeterende master -> slett bare raden
      const { error } = await supabase.from("events").delete().eq("id", masterId);
      if (error) {
        return apiError(
          statusFromSupabaseError(error, 400),
          normalizeSupabaseMessage(error) === "Forbidden" ? "Forbidden" : "Failed to ...",
          requestId,
          { supabase: error.message }
        );
      }

      bumpUserVersion(user.id);
      return NextResponse.json({ ok: true, requestId });
    }

    // ---------- scope: series (slett alt) ----------
    if (scope === "series") {
      const delOv = await supabase.from("events").delete().eq("parent_event_id", masterId);
      if (delOv.error) return apiError(400, "Failed to delete overrides", requestId, { supabase: delOv.error.message });

      const delM = await supabase.from("events").delete().eq("id", masterId);
      if (delM.error) return apiError(400, "Failed to delete master", requestId, { supabase: delM.error.message });

      bumpUserVersion(user.id);
      return NextResponse.json({ ok: true, requestId });
    }

    // scope single/future trenger instanceDate
    const occ = ymd(body.instanceDate);
    if (!occ) return apiError(400, "Missing instanceDate", requestId);

    // ---------- scope: single (slett kun denne datoen) ----------
    if (scope === "single") {
      const ex = rr.exdates.includes(occ) ? rr.exdates : [...rr.exdates, occ].sort();
      const nextRule: RepeatRule = { ...rr, exdates: ex };

      const up = await supabase.from("events").update({ repeat_rule: nextRule }).eq("id", masterId);
      if (up.error) return apiError(400, "Failed to update master exdates", requestId, { supabase: up.error.message });

      const delOv = await supabase.from("events").delete().eq("parent_event_id", masterId).eq("original_date", occ);
      if (delOv.error) return apiError(400, "Failed to delete override", requestId, { supabase: delOv.error.message });

      bumpUserVersion(user.id);
      return NextResponse.json({ ok: true, requestId });
    }

    // ---------- scope: future (slett fra og med dato) ----------
    if (scope === "future") {
      const masterStartYmd = ymdOsloFromTs(master.starts_at);
      const cutUntil = computeCutUntil({ rr, masterStartYmd, occYmd: occ });
      const nextRule: RepeatRule = { ...rr, until: cutUntil };

      const up = await supabase.from("events").update({ repeat_rule: nextRule }).eq("id", masterId);
      if (up.error) return apiError(400, "Failed to shorten series", requestId, { supabase: up.error.message });

      const delOv = await supabase.from("events").delete().eq("parent_event_id", masterId).gte("original_date", occ);
      if (delOv.error) return apiError(400, "Failed to delete future overrides", requestId, { supabase: delOv.error.message });

      bumpUserVersion(user.id);
      return NextResponse.json({ ok: true, requestId });
    }

    return apiError(400, "Unknown scope", requestId);
  } catch (err: any) {
    console.error("[events/delete] unhandled", { requestId, err: err?.message ?? err });
    return apiError(500, "Internal error", requestId);
  }
}
