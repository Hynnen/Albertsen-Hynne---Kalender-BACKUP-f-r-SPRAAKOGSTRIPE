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

  const ownerId = (cal.owner_user_id as string | null) ?? null;
  const candidateIds: string[] = [];

  // Eier av kalenderen varsles (hvis ikke den som endret)
  if (ownerId && ownerId !== actorUserId) {
    candidateIds.push(ownerId);
  }

  // Hvis eier er barn: varsle foreldre/admins i tillegg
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

      for (const p of parents ?? []) {
        if (p.user_id !== actorUserId && !candidateIds.includes(p.user_id)) {
          candidateIds.push(p.user_id);
        }
      }
    }
  }

  if (!candidateIds.length) return;

  // Filtrer på varselpreferanse
  const targets = await filterByPref(admin, candidateIds, "calendar_event");
  if (!targets.length) return;

  const calName = (cal.summary as string | null) ?? "kalender";
  const titlePart = eventTitle?.trim() ? `"${eventTitle.trim()}"` : "En aktivitet";
  const datePart = eventStartISO ? ` – ${formatDateNo(eventStartISO)}` : "";
  const body = `${titlePart}${datePart} ble ${action} i ${calName}`;

  // url="/" tar brukeren til kalendersiden
  await sendPushToFamily(cal.family_id, { title: "Kalenderoppdatering", body, url: "/" }, targets);
}
