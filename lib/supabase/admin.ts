import { createClient as createSupabaseClient } from "@supabase/supabase-js";

/**
 * Service-role-client — omzeilt RLS. Alleen server-side gebruiken, en
 * uitsluitend voor beheertaken zonder gebruikerssessie (bv. de eenmalige
 * projectimport in fase 1, later de n8n-koppeling).
 */
export function createAdminClient() {
  return createSupabaseClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    db: { schema: "werkbon" },
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
