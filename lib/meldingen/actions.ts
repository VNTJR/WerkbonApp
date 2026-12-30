"use server";

import { createClient } from "@/lib/supabase/server";
import type { Afrekening, MeldingStatus, Oorzaak, OpdrachtDoor } from "./types";

async function huidigeMedewerkerId(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data } = await supabase.rpc("huidige_medewerker_id");
  return data as string | null;
}

async function logStatusHistorie(
  supabase: Awaited<ReturnType<typeof createClient>>,
  meldingId: string,
  naar: MeldingStatus,
  door: string | null
) {
  await supabase.from("statushistorie").insert({
    entiteit: "melding",
    entiteit_id: meldingId,
    van: null,
    naar,
    door,
  });
}

export interface MaakMeldingInput {
  projectId: string;
  soort: "meerwerk" | "minderwerk";
  offerteGroepId: string | null; // null = buiten offerte
  omschrijving: string;
  hoeveelheid: number | null;
  eenheid: string | null;
  opdrachtDoor: OpdrachtDoor;
  klantGeinformeerd: boolean;
  directeUitvoering: boolean;
  afrekening: Afrekening | null; // alleen relevant bij directeUitvoering
  handtekeningPad: string | null; // alleen bij directeUitvoering
  regieUren: { medewerker_id: string; uren: number }[]; // alleen bij directeUitvoering + afrekening === 'regie'
  datum: string; // datum van vandaag (Europe/Amsterdam) -- voor de regie-koppeling aan een werkbon
}

export async function maakMelding(input: MaakMeldingInput): Promise<{ melding_id: string }> {
  const supabase = await createClient();
  const medewerkerId = await huidigeMedewerkerId(supabase);

  const status: MeldingStatus = input.directeUitvoering ? "akkoord_ter_plekke" : "gemeld";

  const { data: melding, error: meldingErr } = await supabase
    .from("meldingen")
    .insert({
      project_id: input.projectId,
      soort: input.soort,
      offerte_groep_id: input.offerteGroepId,
      omschrijving: input.omschrijving,
      hoeveelheid: input.hoeveelheid,
      eenheid: input.eenheid,
      opdracht_door: input.opdrachtDoor,
      klant_geinformeerd: input.klantGeinformeerd,
      directe_uitvoering: input.directeUitvoering,
      afrekening: input.directeUitvoering ? input.afrekening : null,
      handtekening_pad: input.directeUitvoering ? input.handtekeningPad : null,
      status,
      gemeld_door: medewerkerId,
    })
    .select("id")
    .single();

  if (meldingErr || !melding) {
    throw new Error(`Melding opslaan mislukt: ${meldingErr?.message}`);
  }

  await logStatusHistorie(supabase, melding.id, status, medewerkerId);

  if (input.directeUitvoering && input.afrekening === "regie" && input.regieUren.length > 0) {
    const { data: werkbon, error: werkbonErr } = await supabase
      .from("werkbonnen")
      .upsert({ project_id: input.projectId, datum: input.datum }, { onConflict: "project_id,datum" })
      .select("id")
      .single();
    if (werkbonErr || !werkbon) throw new Error(`Werkbon voor regie-uren aanmaken mislukt: ${werkbonErr?.message}`);

    const { error: regieErr } = await supabase.from("regie").upsert(
      input.regieUren.map((r) => ({
        melding_id: melding.id,
        werkbon_id: werkbon.id,
        medewerker_id: r.medewerker_id,
        uren: r.uren,
      })),
      { onConflict: "melding_id,werkbon_id,medewerker_id" }
    );
    if (regieErr) throw new Error(`Regie-uren opslaan mislukt: ${regieErr.message}`);
  }

  return { melding_id: melding.id };
}

export interface MeldBlokkadeInput {
  projectId: string;
  oorzaak: Oorzaak;
  omschrijving: string; // het gevolg
}

export async function meldBlokkade(input: MeldBlokkadeInput): Promise<{ melding_id: string }> {
  const supabase = await createClient();
  const medewerkerId = await huidigeMedewerkerId(supabase);

  const { data: melding, error: meldingErr } = await supabase
    .from("meldingen")
    .insert({
      project_id: input.projectId,
      soort: "blokkade",
      oorzaak: input.oorzaak,
      omschrijving: input.omschrijving,
      status: "open",
      gemeld_door: medewerkerId,
    })
    .select("id")
    .single();

  if (meldingErr || !melding) {
    throw new Error(`Blokkade melden mislukt: ${meldingErr?.message}`);
  }

  await logStatusHistorie(supabase, melding.id, "open", medewerkerId);

  return { melding_id: melding.id };
}

export async function koppelFotoAanMelding(projectId: string, meldingId: string, opslagpad: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("fotos").insert({ project_id: projectId, melding_id: meldingId, opslagpad });
  if (error) throw new Error(`Foto koppelen mislukt: ${error.message}`);
}
