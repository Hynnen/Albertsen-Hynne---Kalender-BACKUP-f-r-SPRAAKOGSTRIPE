// app/api/admin/members/role/route.ts
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { userId, role } = await req.json().catch(() => ({}));
  if (!userId) return NextResponse.json({ error: "Missing userId" }, { status: 400 });
  const validRoles = ["admin", "member", "parent", "child"];
  if (!validRoles.includes(role)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }

  // Finn min familie + rolle
  const { data: myMembership, error: myErr } = await supabase
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (myErr) return NextResponse.json({ error: myErr.message }, { status: 400 });
  if (!myMembership) return NextResponse.json({ error: "No family membership" }, { status: 403 });
  if (myMembership.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  // Beskytt mot å fjerne siste admin (enkelt vern)
  if (role !== "admin") {
    const { count } = await supabase
      .from("family_members")
      .select("*", { count: "exact", head: true })
      .eq("family_id", myMembership.family_id)
      .eq("role", "admin");

    if ((count ?? 0) <= 1 && userId === user.id) {
      return NextResponse.json({ error: "Cannot demote last admin" }, { status: 400 });
    }
  }

  const { error } = await supabase
    .from("family_members")
    .update({ role })
    .eq("family_id", myMembership.family_id)
    .eq("user_id", userId);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ ok: true });
}
