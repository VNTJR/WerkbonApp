import type { SupabaseClient } from "@supabase/supabase-js";
import { EINDSTATUS } from "./types";

type WerkbonClient = SupabaseClient<any, any, any>;

/**
 * Lichte telling voor de navigatiebadge -- alleen de statuskolommen, geen
 * foto's/aanwezigheid/joins zoals laadInboxData. Rol-afgeschermd via de
 * *_kantoor_view's (migratie 0008): levert 0 op voor "veld".
 */
export async function telOnafgehandeldeItems(supabase: WerkbonClient): Promise<number> {
  const [{ data: werkbonnen }, { data: meldingen }, { data: inkoop }] = await Promise.all([
    supabase.from("werkbonnen_kantoor_view").select("status"),
    supabase.from("meldingen_kantoor_view").select("soort, status"),
    supabase.from("inkoop_kantoor_view").select("status"),
  ]);

  let aantal = 0;
  for (const w of werkbonnen ?? []) if (w.status !== EINDSTATUS.werkbon) aantal++;
  for (const m of meldingen ?? []) if (m.status !== EINDSTATUS[m.soort as keyof typeof EINDSTATUS]) aantal++;
  for (const i of inkoop ?? []) if (i.status !== EINDSTATUS.inkoop) aantal++;
  return aantal;
}
