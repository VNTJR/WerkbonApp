import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Upload één bestand naar de (private) werkbon-fotos-bucket en geeft het
 * opslagpad terug. Gooit bij een fout -- de aanroeper bepaalt zelf hoe dat
 * getoond wordt (per foto apart, zodat één mislukte upload de rest niet blokkeert).
 */
export async function uploadFoto(supabase: SupabaseClient<any, any, any>, bestand: File, mapPad: string): Promise<string> {
  const pad = `${mapPad}/${Date.now()}-${Math.random().toString(36).slice(2)}-${bestand.name}`;
  const { error } = await supabase.storage.from("werkbon-fotos").upload(pad, bestand);
  if (error) throw error;
  return pad;
}
