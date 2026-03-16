// app/api/admin/invites/create/route.ts
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@supabase/supabase-js";
import { getSubStatus, isPaid } from "@/lib/subscription";
import { FREEMIUM } from "@/lib/freemiumLimits";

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

    const adminClient = createSupabaseAdminClient();

    // Freemium: maks 4 medlemmer
    const subStatus = await getSubStatus(me.family_id);
    if (!isPaid(subStatus)) {
      const { count } = await adminClient
        .from("family_members")
        .select("user_id", { count: "exact", head: true })
        .eq("family_id", me.family_id);
      if ((count ?? 0) >= FREEMIUM.MAX_MEMBERS) {
        return NextResponse.json(
          { error: `Freemium-planen tillater maks ${FREEMIUM.MAX_MEMBERS} familiemedlemmer. Oppgrader for å invitere flere.`, freemium: true },
          { status: 403 }
        );
      }
    }

    // Sjekk om e-posten allerede tilhører et aktivt familiemedlem
    const { data: authUser } = await adminClient
      .schema("auth")
      .from("users")
      .select("id")
      .eq("email", normEmail)
      .maybeSingle();

    if (authUser?.id) {
      const { data: existingMember } = await adminClient
        .from("family_members")
        .select("family_id")
        .eq("user_id", authUser.id)
        .maybeSingle();

      if (existingMember) {
        if (existingMember.family_id === me.family_id) {
          return NextResponse.json(
            { error: `${normEmail} er allerede familiemedlem. Ingen ny invitasjon nødvendig.` },
            { status: 409 }
          );
        } else {
          return NextResponse.json(
            { error: `${normEmail} tilhører allerede en annen familie og kan ikke inviteres hit.` },
            { status: 409 }
          );
        }
      }
    }

    // Kanseller ev. gamle pending invites for samme e-post i samme familie
    await supabase
      .from("family_invites")
      .update({ status: "cancelled" })
      .eq("family_id", me.family_id)
      .ilike("email", normEmail)
      .eq("status", "pending");

    // Håndter kalender-tilknytning (opprett eller finn eksisterende)
    let inviteCalendarId: string | null = null;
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

    // 2) Send magic link via Supabase (implicit flow — ingen PKCE-verifier nødvendig).
    // /set-password håndterer nå alt selv via /api/invites/claim (admin API) +
    // signInWithPassword, så vi trenger ikke gå innom /auth/confirm lenger.
    const origin = await getOrigin(req);
    const emailRedirectTo = `${origin}/set-password?token=${invite.token}`;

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
      await supabase.from("family_invites").delete().eq("id", invite.id);
      return NextResponse.json({ error: otpErr.message }, { status: 400 });
    }

    // Returner signupUrl så admin kan dele den manuelt (SMS, chat, etc.)
    const signupUrl = `${origin}/signup?inviteToken=${invite.token}`;
    return NextResponse.json({ ok: true, mailed: true, signupUrl });
  } catch (e: any) {
    console.error("INVITE CREATE 500:", e);
    return NextResponse.json(
      { error: e?.message ?? "Internal Server Error", stack: e?.stack },
      { status: 500 }
    );
  }
}
