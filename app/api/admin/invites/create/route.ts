// app/api/admin/invites/create/route.ts
// app/api/admin/invites/create/route.ts
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@supabase/supabase-js";

async function getOrigin(req: Request) {
  const h = await headers();
  const proto = h.get("x-forwarded-proto") ?? "http";
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host) return `${proto}://${host}`;
  return new URL(req.url).origin;
}

export async function POST(req: Request) {
  try {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
      return NextResponse.json({ error: "Missing NEXT_PUBLIC_SUPABASE_URL" }, { status: 500 });
    }
    if (!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      return NextResponse.json({ error: "Missing NEXT_PUBLIC_SUPABASE_ANON_KEY" }, { status: 500 });
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({} as any));
    const normEmail = String(body.email ?? "")
      .replace(/\s+/g, "")
      .trim()
      .toLowerCase();

    const validRoles = ["admin", "member", "parent", "child"];
    const normRole = validRoles.includes(body.role) ? body.role : "member";
    // calendarOption: "none" | "new" | "<existing-calendar-uuid>"
    const calendarOption = (body?.calendarOption ?? "none").toString().trim();
    const calendarName = (body?.calendarName ?? "").toString().trim();
    if (!normEmail) return NextResponse.json({ error: "Missing email" }, { status: 400 });

    // Finn familie + min rolle
    const { data: me, error: meErr } = await supabase
      .from("family_members")
      .select("family_id, role")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();

    if (meErr) return NextResponse.json({ error: meErr.message }, { status: 400 });
    if (!me) return NextResponse.json({ error: "No family membership" }, { status: 403 });
    if (me.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    // Før: kanseller ev. gamle pending invites for samme e-post i samme familie
    await supabase
      .from("family_invites")
      .update({ status: "cancelled" })
      .eq("family_id", me.family_id)
      .ilike("email", normEmail)      // mer robust enn eq() hvis casing varierer
      .eq("status", "pending");
    // Håndter kalender-tilknytning (opprett eller finn eksisterende)
    let inviteCalendarId: string | null = null;
    const adminClient = createSupabaseAdminClient();
    if (calendarOption === "new" && calendarName) {
      const { data: newCal } = await adminClient
        .from("calendars")
        .insert({ family_id: me.family_id, summary: calendarName })
        .select("id")
        .single();
      inviteCalendarId = newCal?.id ?? null;
    } else if (calendarOption !== "none" && calendarOption.length > 10) {
      inviteCalendarId = calendarOption;
    }

    // 1) DB-invite
    const { data: invite, error: insErr } = await supabase
      .from("family_invites")
      .insert({
        family_id: me.family_id,
        email: normEmail,
        role: normRole,
        created_by: user.id,
        ...(inviteCalendarId ? { calendar_id: inviteCalendarId } : {}),
      })
      .select("id, token")
      .single();

    if (insErr) return NextResponse.json({ error: insErr.message }, { status: 400 });

    // 2) Send magic link (OTP) via Supabase
    const origin = await getOrigin(req);
    const next = `/accept-invite?token=${invite.token}`;
    const emailRedirectTo = `${origin}/auth/callback?next=${encodeURIComponent(next)}`;

    // stateless client (ingen cookies/session lokalt)
    // flowType: 'implicit' → sender token_hash i e-postlenken, ikke PKCE-kode.
    // Uten dette vil PKCE-verifier ikke lagres noe sted (persistSession: false),
    // og code-exchange i /auth/callback vil feile.
    const authClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
          flowType: "implicit",
        },
      }
    );

    const { error: otpErr } = await authClient.auth.signInWithOtp({
      email: normEmail,
      options: {
        emailRedirectTo,
        shouldCreateUser: true,
      },
    });

    if (otpErr) {
      // rydde opp DB-invite hvis mail feiler
      await supabase.from("family_invites").delete().eq("id", invite.id);
      return NextResponse.json({ error: otpErr.message, where: "signInWithOtp" }, { status: 400 });
    }

    return NextResponse.json({ ok: true, mailed: true, acceptUrl: next });
  } catch (e: any) {
    console.error("INVITE CREATE 500:", e);
    return NextResponse.json(
      { error: e?.message ?? "Internal Server Error", stack: e?.stack },
      { status: 500 }
    );
  }
}
