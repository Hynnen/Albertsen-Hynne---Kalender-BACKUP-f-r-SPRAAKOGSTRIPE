// lib/subscriptionEvents.ts
// Logger hendelser til subscription_events-tabellen.
// external_event_id brukes for idempotens — samme Vipps-event behandles bare én gang.

import type { SupabaseClient } from "@supabase/supabase-js";

export async function logSubEvent(
  admin: SupabaseClient,
  familyId: string,
  eventType: string,
  payload?: Record<string, unknown>,
  externalEventId?: string
): Promise<void> {
  await admin.from("subscription_events").insert({
    family_id: familyId,
    event_type: eventType,
    payload: payload ?? null,
    external_event_id: externalEventId ?? null,
  }).then(() => {});
}

/**
 * Sjekker om en ekstern event-ID allerede er behandlet.
 * Returnerer true hvis den finnes i subscription_events.
 */
export async function isEventAlreadyProcessed(
  admin: SupabaseClient,
  externalEventId: string
): Promise<boolean> {
  const { data } = await admin
    .from("subscription_events")
    .select("id")
    .eq("external_event_id", externalEventId)
    .limit(1)
    .maybeSingle();
  return !!data;
}
