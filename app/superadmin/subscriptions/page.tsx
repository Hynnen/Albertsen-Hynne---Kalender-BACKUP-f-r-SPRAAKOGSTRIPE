import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import SubscriptionsClient from "./SubscriptionsClient";

export const metadata = { title: "Superadmin – Abonnementer" };

export default async function SuperadminSubscriptionsPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  const saEmail = process.env.SUPERADMIN_EMAIL ?? "";
  if (!user || !saEmail || user.email !== saEmail) redirect("/");

  return <SubscriptionsClient />;
}
