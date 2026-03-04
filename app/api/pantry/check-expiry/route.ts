// app/api/pantry/check-expiry/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendPushToFamily } from "@/lib/push";
import { filterByPref } from "@/lib/notificationPrefs";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: membership } = await supabase
    .from("family_members")
    .select("family_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!membership) return NextResponse.json({ error: "No family membership" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const days: number = typeof body?.days === "number" ? Math.max(1, Math.min(30, body.days)) : 3;

  const admin = createSupabaseAdminClient();

  // Threshold date: today + days
  const threshold = new Date();
  threshold.setDate(threshold.getDate() + days);
  const thresholdStr = threshold.toISOString().slice(0, 10);
  const todayStr = new Date().toISOString().slice(0, 10);

  // Fetch expiring items with location name
  const { data: items, error } = await admin
    .from("pantry_items")
    .select("id, name, expiry_date, location_id, pantry_locations(name)")
    .eq("family_id", membership.family_id)
    .not("expiry_date", "is", null)
    .lte("expiry_date", thresholdStr);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!items?.length) return NextResponse.json({ ok: true, sent: 0, items: 0 });

  // Group by location
  const byLocation = new Map<string, { locationName: string; names: string[] }>();
  for (const item of items) {
    const loc = (item.pantry_locations as unknown as { name: string } | null);
    const locName = loc?.name ?? "Ukjent";
    if (!byLocation.has(item.location_id)) {
      byLocation.set(item.location_id, { locationName: locName, names: [] });
    }
    byLocation.get(item.location_id)!.names.push(item.name);
  }

  // Get all family members for push (filtered by pantry_expiry pref)
  const { data: allMembers } = await admin
    .from("family_members")
    .select("user_id")
    .eq("family_id", membership.family_id);

  const allUserIds = (allMembers ?? []).map((m) => m.user_id);
  const targets = await filterByPref(admin, allUserIds, "pantry_expiry");

  if (!targets.length) return NextResponse.json({ ok: true, sent: 0, items: items.length });

  let totalSent = 0;

  // Send one push per location
  for (const [, { locationName, names }] of byLocation) {
    const count = names.length;
    const expiredItems = items.filter(
      (i) => (i.pantry_locations as unknown as { name: string } | null)?.name === locationName && i.expiry_date! <= todayStr
    );
    const isExpired = expiredItems.length > 0;

    const title = isExpired ? "Varer er utløpt" : "Varer utløper snart";
    const body =
      count === 1
        ? `${names[0]} på ${locationName}`
        : `${count} varer på ${locationName}`;

    try {
      const sent = await sendPushToFamily(
        membership.family_id,
        { title, body, url: "/matlager" },
        targets
      );
      totalSent += sent;
    } catch {
      // Non-critical
    }
  }

  return NextResponse.json({ ok: true, sent: totalSent, items: items.length });
}
