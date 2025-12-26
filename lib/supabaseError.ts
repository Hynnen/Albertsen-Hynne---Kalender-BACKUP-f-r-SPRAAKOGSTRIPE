// lib/supabaseError.ts
export function statusFromSupabaseError(err: any, fallback = 400) {
  const msg = String(err?.message ?? "");
  const code = String(err?.code ?? ""); // Postgres error code hvis den finnes

  // Postgres: insufficient_privilege
  if (code === "42501") return 403;

  // Postgres: unique_violation
  if (code === "23505") return 409;

  // Vanlige Supabase/RLS-tekster
  if (/row level security|row-level security|rls|permission denied|not allowed/i.test(msg)) return 403;

  return fallback;
}

export function normalizeSupabaseMessage(err: any) {
  const msg = String(err?.message ?? "Unknown error");
  if (/row level security|row-level security|rls|permission denied|not allowed/i.test(msg)) return "Forbidden";
  return msg;
}
