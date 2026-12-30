"use server";

import { createClient } from "@/lib/supabase/server";
import type { Documentsoort, Koppelsoort } from "./types";

export async function maakLeverancier(naam: string): Promise<{ id: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("leveranciers").insert({ naam: naam.trim() }).select("id").single();
  if (error || !data) throw new Error(`Leverancier aanmaken mislukt: ${error?.message}`);
  return { id: data.id };
}

export interface RegistreerInkoopInput {
  projectId: string;
  documentsoort: Documentsoort;
  leverancierId: string | null;
  nummer: string | null;
  bedragExcl: number | null;
  koppelsoort: Koppelsoort;
  offerteGroepId: string | null; // alleen bij koppelsoort === 'groep'
  meldingId: string | null; // alleen bij koppelsoort === 'melding'
  offerteRegelIds: string[]; // alleen bij koppelsoort === 'regels'
}

export async function registreerInkoop(input: RegistreerInkoopInput): Promise<{ inkoop_id: string }> {
  const supabase = await createClient();
  const { data: medewerkerId } = await supabase.rpc("huidige_medewerker_id");

  const { data: inkoop, error: inkoopErr } = await supabase
    .from("inkoop")
    .insert({
      project_id: input.projectId,
      documentsoort: input.documentsoort,
      leverancier_id: input.leverancierId,
      nummer: input.nummer,
      bedrag_excl: input.bedragExcl,
      koppelsoort: input.koppelsoort,
      offerte_groep_id: input.koppelsoort === "groep" ? input.offerteGroepId : null,
      melding_id: input.koppelsoort === "melding" ? input.meldingId : null,
      status: "geregistreerd",
      geregistreerd_door: medewerkerId,
    })
    .select("id")
    .single();

  if (inkoopErr || !inkoop) {
    throw new Error(`Inkoop opslaan mislukt: ${inkoopErr?.message}`);
  }

  if (input.koppelsoort === "regels" && input.offerteRegelIds.length > 0) {
    const { error: koppelErr } = await supabase
      .from("inkoop_regels")
      .insert(input.offerteRegelIds.map((offerte_regel_id) => ({ inkoop_id: inkoop.id, offerte_regel_id })));
    if (koppelErr) throw new Error(`Koppelen aan offerteregels mislukt: ${koppelErr.message}`);
  }

  return { inkoop_id: inkoop.id };
}

export async function koppelFotoAanInkoop(projectId: string, inkoopId: string, opslagpad: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("fotos").insert({ project_id: projectId, inkoop_id: inkoopId, opslagpad });
  if (error) throw new Error(`Foto koppelen mislukt: ${error.message}`);
}
