"use server";

import { createClient } from "@/lib/supabase/server";
import type { NaslagEenheid } from "./types";

export async function legNaslagVast(
  offerteRegelId: string,
  soortWerkId: string,
  hoeveelheid: number | null,
  eenheid: NaslagEenheid | null
): Promise<void> {
  const supabase = await createClient();
  const { data: medewerkerId } = await supabase.rpc("huidige_medewerker_id");

  const { error } = await supabase.from("offerte_regel_naslag").upsert(
    {
      offerte_regel_id: offerteRegelId,
      soort_werk_id: soortWerkId,
      hoeveelheid,
      eenheid,
      uitgesloten: false,
      uitsluit_reden: null,
      vastgelegd_door: medewerkerId,
    },
    { onConflict: "offerte_regel_id" }
  );
  if (error) throw new Error(`Vastleggen mislukt: ${error.message}`);
}

export async function sluitPostUit(offerteRegelId: string, reden: string): Promise<void> {
  const supabase = await createClient();
  const { data: medewerkerId } = await supabase.rpc("huidige_medewerker_id");

  const { error } = await supabase.from("offerte_regel_naslag").upsert(
    {
      offerte_regel_id: offerteRegelId,
      uitgesloten: true,
      uitsluit_reden: reden,
      vastgelegd_door: medewerkerId,
    },
    { onConflict: "offerte_regel_id" }
  );
  if (error) throw new Error(`Uitsluiten mislukt: ${error.message}`);
}
