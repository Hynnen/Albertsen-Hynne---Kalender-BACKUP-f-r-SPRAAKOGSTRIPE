// app/api/feedback/route.ts
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sendPushToUserIds } from "@/lib/push";
import { filterByPref } from "@/lib/notificationPrefs";

export const runtime = "nodejs";

const SUPERADMIN_EMAIL = process.env.SUPERADMIN_EMAIL ?? "";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);

  const type = (body?.type ?? "contact").toString().trim();
  const subject = (body?.subject ?? "").toString().trim() || null;
  const message = (body?.message ?? "").toString().trim();
  const pageUrl = (body?.page_url ?? "").toString().trim() || null;

  if (!message) {
    return NextResponse.json({ error: "Mangler beskrivelse" }, { status: 400 });
  }

  // Hent bruker-id og e-post hvis innlogget
  let userId: string | null = null;
  let userEmail: string | null = (body?.email ?? "").toString().trim() || null;

  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      userId = user.id;
      if (!userEmail && user.email) userEmail = user.email;
    }
  } catch {
    // Ikke innlogget er OK — anonym tilbakemelding
  }

  const adminClient = createSupabaseAdminClient();
  const { error } = await adminClient.from("feedback").insert({
    type,
    subject,
    message,
    email: userEmail,
    user_id: userId,
    page_url: pageUrl,
  });

  if (error) {
    console.error("Feedback insert error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Push to superadmin (awaited so Vercel doesn't kill the function before it completes)
  if (SUPERADMIN_EMAIL) {
    try {
      const { data: authList } = await adminClient.auth.admin.listUsers({ perPage: 1000 });
      const saUser = authList?.users.find((u) => u.email === SUPERADMIN_EMAIL);
      if (saUser) {
        const targets = await filterByPref(adminClient, [saUser.id], "feedback_received");
        if (targets.length) {
          const preview = message.length > 60 ? message.slice(0, 57) + "…" : message;
          await sendPushToUserIds(targets, { title: "Ny tilbakemelding", body: preview, url: "/admin" });
        }
      }
    } catch {
      // Non-critical — ikke blokker respons ved push-feil
    }
  }

  return NextResponse.json({ ok: true });
}
