// lib/calendarNotif.ts
// Sender push-varsel når noen legger til eller endrer en aktivitet i en kalender.
// Varsler:
//   - Eieren av kalenderen (hvis ikke den som endret)
//   - Andre foreldre/admins (hvis kalender-eieren er et barn)

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendPushToFamily } from "@/lib/push";
import { filterByPref } from "@/lib/notificationPrefs";

const DAYS_NO = ["Søndag", "Mandag", "Tirsdag", "Onsdag", "Torsdag", "Fredag", "Lørdag"];
const MONTHS_NO = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];

function formatDateNo(iso: string): string {
  // Bruker Oslo-tid for å unngå at datoer forskyves
  try {
    const d = new Date(iso);
    const oslo = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Europe/Oslo",
      weekday: "long",
      day: "numeric",
      month: "long",
    }).formatToParts(d);

    const weekday = oslo.find((p) => p.type === "weekday")?.value ?? "";
    const day = oslo.find((p) => p.type === "day")?.value ?? "";
    const month = oslo.find((p) => p.type === "month")?.value ?? "";

    // sv-SE returnerer månedsnavn på svensk — konverter til norsk via indeks
    const monthIndex = d.toLocaleDateString("en-US", { timeZone: "Europe/Oslo", month: "numeric" });
    const monthNo = MONTHS_NO[parseInt(monthIndex, 10) - 1] ?? month;

    // Ukedagnavn: sv-SE gir "måndag" etc. — oversett til norsk
    const dayIndex = d.toLocaleDateString("en-US", { timeZone: "Europe/Oslo", weekday: "narrow" });
    // Enklere: hent ukedagindeks direkte
    const utcDate = new Date(iso);
    const osloDateStr = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo", year: "numeric", month: "2-digit", day: "2-digit" }).format(utcDate);
    const [, , dayNum] = osloDateStr.split("-").map(Number);
    const osloDay = new Date(`${osloDateStr}T12:00:00+01:00`).getDay();
    const dayNo = DAYS_NO[osloDay] ?? weekday;

    return `${dayNo} ${dayNum}. ${monthNo}`;
  } catch {
    return "";
  }
}

export async function notifyCalendarEvent(opts: {
  calendarId: string;
  actorUserId: string;
  eventTitle: string;
  action: "la til" | "endret";
  eventStartISO?: string;
}): Promise<void> {
  const { calendarId, actorUserId, eventTitle, action, eventStartISO } = opts;

  const admin = createSupabaseAdminClient();

  // Hent kalender-info (eier + familietilhørighet)
  const { data: cal } = await admin
    .from("calendars")
    .select("family_id, summary, owner_user_id")
    .eq("id", calendarId)
    .maybeSingle();

  if (!cal?.family_id) return;

  // Hent aktørens visningsnavn
  const { data: actorProfile } = await admin
    .from("profiles")
    .select("display_name")
    .eq("id", actorUserId)
    .maybeSingle();
  const actorName = (actorProfile?.display_name as string | null)?.trim() || null;

  const ownerId = (cal.owner_user_id as string | null) ?? null;
  const calName = (cal.summary as string | null) ?? "kalender";
  const titlePart = eventTitle?.trim() ? `"${eventTitle.trim()}"` : "En aktivitet";
  const datePart = eventStartISO ? ` – ${formatDateNo(eventStartISO)}` : "";
  const actorPart = actorName ? `${actorName} ${action}` : `Noen ${action === "la til" ? "la til" : "endret"}`;
  const body = `${actorPart} ${titlePart}${datePart} i ${calName}`;

  // Eier av kalenderen varsles via "calendar_event"-pref (hvis ikke den som endret)
  if (ownerId && ownerId !== actorUserId) {
    const ownerTargets = await filterByPref(admin, [ownerId], "calendar_event");
    if (ownerTargets.length) {
      await sendPushToFamily(cal.family_id, { title: "Kalenderoppdatering", body, url: "/" }, ownerTargets);
    }
  }

  // Hvis eier er barn: varsle foreldre/admins via "child_calendar_event"-pref
  if (ownerId) {
    const { data: ownerMembership } = await admin
      .from("family_members")
      .select("role")
      .eq("user_id", ownerId)
      .eq("family_id", cal.family_id)
      .maybeSingle();

    if (ownerMembership?.role === "child") {
      const { data: parents } = await admin
        .from("family_members")
        .select("user_id")
        .eq("family_id", cal.family_id)
        .in("role", ["admin", "parent"]);

      const parentIds = (parents ?? [])
        .map((p) => p.user_id)
        .filter((uid) => uid !== actorUserId);

      if (parentIds.length) {
        const parentTargets = await filterByPref(admin, parentIds, "child_calendar_event");
        if (parentTargets.length) {
          await sendPushToFamily(cal.family_id, { title: "Kalenderoppdatering", body, url: "/" }, parentTargets);
        }
      }
    }
  }
}
