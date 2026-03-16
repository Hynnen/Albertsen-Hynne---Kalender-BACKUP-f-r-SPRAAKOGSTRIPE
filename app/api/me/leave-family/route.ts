// app/api/me/leave-family/route.ts
// Melder brukeren ut av familien uten å slette kontoen.
// Hvis admin er eneste admin med andre medlemmer: blokkert (må overføre adminrollen først).
// Hvis siste medlem: sletter hele familien.
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { deleteFamilyData } from "@/lib/deleteFamilyData";

export const runtime = "nodejs";

export async function POST() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createSupabaseAdminClient();

  const { data: membership } = await admin
    .from("family_members")
    .select("family_id, role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!membership) return NextResponse.json({ error: "Ingen familiemedlemskap funnet" }, { status: 403 });

  const familyId = membership.family_id as string;

  const { data: allMembers } = await admin
    .from("family_members")
    .select("user_id, role")
    .eq("family_id", familyId);

  const members = allMembers ?? [];
  const otherMembers = members.filter((m) => m.user_id !== user.id);

  // Blokkér admin uten etterfølger
  if (membership.role === "admin" && otherMembers.length > 0) {
    const otherAdmins = otherMembers.filter((m) => m.role === "admin");
    if (otherAdmins.length === 0) {
      return NextResponse.json(
        { error: "Du er eneste admin. Velg en ny admin før du forlater familien.", needsAdminTransfer: true },
        { status: 403 }
      );
    }
  }

  if (otherMembers.length === 0) {
    // Siste medlem — slett hele familien
    await deleteFamilyData(admin, familyId);
  } else {
    // Andre medlemmer finnes — fjern kun denne brukeren
    await admin
      .from("calendars")
      .update({ owner_user_id: null })
      .eq("family_id", familyId)
      .eq("owner_user_id", user.id);

    await admin.from("family_members").delete().eq("user_id", user.id).eq("family_id", familyId);
  }

  return NextResponse.json({ ok: true });
}
