// app/api/me/notification-prefs/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { NotifPrefs } from "@/lib/notificationPrefs";

export const runtime = "nodejs";

const SUPERADMIN_EMAIL = process.env.SUPERADMIN_EMAIL ?? "";

const ALLOWED_KEYS: (keyof NotifPrefs)[] = [
  "feedback_received",
  "task_assigned",
  "payment_received",
  "task_completed",
  "task_needs_verification",
  "task_proposed",
  "proposal_reviewed",
  "pantry_expiry",
  "calendar_event",
  "child_calendar_event",
];

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: membership } = await supabase
    .from("family_members")
    .select("role, family_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  const role = membership?.role ?? null;
  const isSuperadmin = !!(SUPERADMIN_EMAIL && user.email === SUPERADMIN_EMAIL);

  const admin = createSupabaseAdminClient();
  const { data: row } = await admin
    .from("user_ui_prefs")
    .select("notification_prefs")
    .eq("user_id", user.id)
    .maybeSingle();

  const prefs: NotifPrefs = (row?.notification_prefs as NotifPrefs) ?? {};

  return NextResponse.json({ prefs, role, isSuperadmin });
}

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Ugyldig payload" }, { status: 400 });
  }

  // Only allow whitelisted keys
  const patch: Partial<NotifPrefs> = {};
  for (const key of ALLOWED_KEYS) {
    if (key in body && typeof body[key] === "boolean") {
      patch[key] = body[key];
    }
  }

  const admin = createSupabaseAdminClient();

  // Fetch existing prefs first
  const { data: existing } = await admin
    .from("user_ui_prefs")
    .select("notification_prefs")
    .eq("user_id", user.id)
    .maybeSingle();

  const currentPrefs: NotifPrefs = (existing?.notification_prefs as NotifPrefs) ?? {};
  const newPrefs: NotifPrefs = { ...currentPrefs, ...patch };

  const { error } = await admin
    .from("user_ui_prefs")
    .upsert(
      { user_id: user.id, notification_prefs: newPrefs, updated_at: new Date().toISOString() },
      { onConflict: "user_id" }
    );

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, prefs: newPrefs });
}
