"use server";

import { createClient } from "@/lib/supabase/server";
import type { Dagdeel } from "./types";

export interface VerstuurWerkbonInput {
  projectId: string;
  datum: string;
  aanwezigheid: { medewerker_id: string; dagdeel: Dagdeel }[];
  /** Alleen de regels waarvan de stand sinds het laden daadwerkelijk is gewijzigd. */
  gewijzigdeVoortgang: { offerte_regel_id: string; percentage?: number | null; werkelijk_aantal?: number | null }[];
  /** Alleen de uren-invoer die sinds het laden daadwerkelijk is gewijzigd. */
  gewijzigdeUren: { medewerker_id: string; offerte_regel_id: string; uren: number }[];
  opmerking: string;
}

export async function verstuurWerkbon(input: VerstuurWerkbonInput): Promise<{ werkbon_id: string }> {
  const supabase = await createClient();

  // RPC i.p.v. een SELECT op medewerkers -- "authenticated" heeft daar bewust
  // geen rechtstreeks leesrecht op (zie medewerkers_view), deze SQL-functie
  // draait met SECURITY DEFINER en mag dat wel.
  const { data: medewerkerId } = await supabase.rpc("huidige_medewerker_id");

  const { data: werkbon, error: werkbonErr } = await supabase
    .from("werkbonnen")
    .upsert(
      {
        project_id: input.projectId,
        datum: input.datum,
        opmerking: input.opmerking || null,
        ingediend_door: medewerkerId ?? null,
      },
      { onConflict: "project_id,datum" }
    )
    .select("id")
    .single();

  if (werkbonErr || !werkbon) {
    throw new Error(`Werkbon opslaan mislukt: ${werkbonErr?.message}`);
  }

  // Upsert i.p.v. delete-dan-insert: dat laatste is niet race-safe -- een
  // dubbele tik op "versturen" (bv. traag mobiel netwerk) kan twee bijna-
  // gelijktijdige aanroepen geven die elkaars delete/insert kruisen en op
  // dezelfde primary key botsen. Verwijderen gebeurt apart, en raakt alleen
  // mensen die niet meer in de nieuwe lijst staan.
  const aanwezigeIds = input.aanwezigheid.map((a) => a.medewerker_id);
  const opruimQuery = supabase.from("werkbon_aanwezigheid").delete().eq("werkbon_id", werkbon.id);
  await (aanwezigeIds.length > 0 ? opruimQuery.not("medewerker_id", "in", `(${aanwezigeIds.join(",")})`) : opruimQuery);

  if (input.aanwezigheid.length > 0) {
    const { error: aanwezigheidErr } = await supabase.from("werkbon_aanwezigheid").upsert(
      input.aanwezigheid.map((a) => ({ werkbon_id: werkbon.id, medewerker_id: a.medewerker_id, dagdeel: a.dagdeel })),
      { onConflict: "werkbon_id,medewerker_id" }
    );
    if (aanwezigheidErr) throw new Error(`Aanwezigheid opslaan mislukt: ${aanwezigheidErr.message}`);
  }

  if (input.gewijzigdeVoortgang.length > 0) {
    const { error: voortgangErr } = await supabase.from("voortgang").insert(
      input.gewijzigdeVoortgang.map((v) => ({
        werkbon_id: werkbon.id,
        offerte_regel_id: v.offerte_regel_id,
        percentage: v.percentage ?? null,
        werkelijk_aantal: v.werkelijk_aantal ?? null,
      }))
    );
    if (voortgangErr) throw new Error(`Voortgang opslaan mislukt: ${voortgangErr.message}`);
  }

  if (input.gewijzigdeUren.length > 0) {
    const { error: urenErr } = await supabase.from("uren").upsert(
      input.gewijzigdeUren.map((u) => ({
        werkbon_id: werkbon.id,
        medewerker_id: u.medewerker_id,
        offerte_regel_id: u.offerte_regel_id,
        uren: u.uren,
      })),
      { onConflict: "werkbon_id,medewerker_id,offerte_regel_id" }
    );
    if (urenErr) throw new Error(`Uren opslaan mislukt: ${urenErr.message}`);
  }

  return { werkbon_id: werkbon.id };
}
