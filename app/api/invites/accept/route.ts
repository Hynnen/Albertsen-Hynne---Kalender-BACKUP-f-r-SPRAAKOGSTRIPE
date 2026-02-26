import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { token } = await req.json().catch(() => ({}));
  if (!token) {
    return NextResponse.json({ error: "Missing token" }, { status: 400 });
  }

  // Hent kalender-id fra inviten FØR RPC-kallet (status kan endres av RPC)
  const admin = createSupabaseAdminClient();
  const { data: inviteData } = await admin
    .from("family_invites")
    .select("calendar_id")
    .eq("token", token)
    .maybeSingle();

  const { data, error } = await supabase.rpc("accept_family_invite", {
    p_token: token,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  // Knytt kalender til brukeren hvis inviten hadde en forhåndstilknyttet kalender
  if (inviteData?.calendar_id) {
    await admin
      .from("calendars")
      .update({ owner_user_id: user.id })
      .eq("id", inviteData.calendar_id);
  }

  return NextResponse.json({ ok: true, familyId: data });
}
