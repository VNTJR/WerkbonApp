import type { SupabaseClient } from "@supabase/supabase-js";
import type { MeldingenData } from "./types";

type WerkbonClient = SupabaseClient<any, any, any>;

export async function laadMeldingenData(supabase: WerkbonClient, projectId: string): Promise<MeldingenData> {
  const [{ data: project }, { data: groepen }, { data: medewerkers }, { data: meldingen }] = await Promise.all([
    supabase.from("projecten").select("id, naam").eq("id", projectId).single(),
    supabase.from("offerte_groepen").select("id, pad, ruimte, fase, deelproject").eq("project_id", projectId).order("volgorde"),
    supabase.from("medewerkers_view").select("id, naam").eq("actief", true).order("naam"),
    supabase
      .from("meldingen_view")
      .select(
        "id, soort, offerte_groep_id, omschrijving, hoeveelheid, eenheid, opdracht_door, klant_geinformeerd, directe_uitvoering, afrekening, handtekening_pad, oorzaak, status, gemeld_op"
      )
      .eq("project_id", projectId)
      .order("gemeld_op", { ascending: false }),
  ]);

  if (!project) throw new Error("Project niet gevonden");

  return {
    project,
    groepen: (groepen ?? []).map((g: { id: string; deelproject: string | null; fase: string | null; ruimte: string }) => ({
      id: g.id,
      label: g.deelproject ?? g.fase ?? g.ruimte,
    })),
    medewerkers: medewerkers ?? [],
    meldingen: meldingen ?? [],
  };
}
