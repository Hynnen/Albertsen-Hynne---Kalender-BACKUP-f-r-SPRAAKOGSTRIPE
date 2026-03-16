// lib/subscription.ts
// Server-side helpers for subscription status checks.
// Used by API routes (admin client) and middleware (session client).

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type SubStatus =
  | "freemium"
  | "trialing"
  | "active"
  | "past_due"
  | "paused"
  | "cancelled"
  | "expired"
  | "gifted";

export type SubRow = {
  status: string;
  grace_period_end: string | null;
  current_period_end: string | null;
};

/** Compute the effective status from a raw DB row. */
export function effectiveStatus(row: SubRow | null | undefined): SubStatus {
  if (!row) return "freemium";
  const now = new Date();

  if (row.status === "past_due") {
    if (row.grace_period_end && new Date(row.grace_period_end) < now) {
      return "expired";
    }
    return "past_due";
  }

  if (row.status === "cancelled") {
    if (row.current_period_end && new Date(row.current_period_end) > now) {
      // Still within the paid period — treat as active until it runs out
      return "active";
    }
    // Period has ended → revert to freemium
    return "freemium";
  }

  return row.status as SubStatus;
}

/**
 * Fetch effective subscription status for a family.
 * Uses service-role client — safe for server-side API routes.
 */
export async function getSubStatus(familyId: string): Promise<SubStatus> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("family_subscriptions")
    .select("status, grace_period_end, current_period_end")
    .eq("family_id", familyId)
    .maybeSingle();

  return effectiveStatus(data);
}

/** True = full paid access (not restricted to freemium features). */
export function isPaid(status: SubStatus): boolean {
  return ["trialing", "active", "past_due", "gifted"].includes(status);
}

/**
 * True = user should be redirected to /billing.
 * paused and expired are hard blocks.
 * freemium is allowed (limited features).
 */
export function isBlocked(status: SubStatus): boolean {
  return status === "paused" || status === "expired";
}
