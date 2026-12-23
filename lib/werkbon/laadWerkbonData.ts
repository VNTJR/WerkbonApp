import type { SupabaseClient } from "@supabase/supabase-js";
import { vandaagNL } from "@/lib/datum";
import type { Dagdeel, OfferteGroepRow, WerkbonData } from "./types";

type WerkbonClient = SupabaseClient<any, any, any>;

export async function laadWerkbonData(supabase: WerkbonClient, projectId: string): Promise<WerkbonData> {
  const datum = vandaagNL();

  const [{ data: project }, { data: groepen }, { data: regels }, { data: medewerkers }] = await Promise.all([
    supabase.from("projecten").select("id, naam, adres").eq("id", projectId).single(),
    supabase.from("offerte_groepen").select("id, pad, ruimte, fase, deelproject, volgorde").eq("project_id", projectId).order("volgorde"),
    supabase
      .from("offerte_regels_view")
      .select("id, groep_id, omschrijving, regelsoort, begroot_aantal, eenheid, volgorde, arbeid")
      .neq("regelsoort", "opslag") // opslag is nooit zichtbaar voor het veld
      .order("volgorde"),
    supabase.from("medewerkers_view").select("id, naam").eq("actief", true).order("naam"),
  ]);

  if (!project) throw new Error("Project niet gevonden");

  const regelsPerGroep = new Map<string, OfferteGroepRow["regels"]>();
  for (const r of regels ?? []) {
    if (!regelsPerGroep.has(r.groep_id)) regelsPerGroep.set(r.groep_id, []);
    regelsPerGroep.get(r.groep_id)!.push(r);
  }

  const groepenMetRegels: OfferteGroepRow[] = (groepen ?? [])
    .map((g) => ({ ...g, regels: regelsPerGroep.get(g.id) ?? [] }))
    .filter((g) => g.regels.length > 0); // groep zonder zichtbare regels (alleen opslag) niet tonen

  const alleRegelIds = groepenMetRegels.flatMap((g) => g.regels.map((r) => r.id));

  const { data: werkbon } = await supabase
    .from("werkbonnen")
    .select("id, opmerking, werkbon_aanwezigheid(medewerker_id, dagdeel), fotos(id, opslagpad)")
    .eq("project_id", projectId)
    .eq("datum", datum)
    .maybeSingle();

  const [{ data: voortgangRows }, { data: urenRows }] = await Promise.all([
    alleRegelIds.length > 0
      ? supabase
          .from("voortgang")
          .select("offerte_regel_id, percentage, werkelijk_aantal, gemeld_op")
          .in("offerte_regel_id", alleRegelIds)
          .order("gemeld_op", { ascending: false })
      : Promise.resolve({ data: [] }),
    werkbon ? supabase.from("uren").select("medewerker_id, offerte_regel_id, uren").eq("werkbon_id", werkbon.id) : Promise.resolve({ data: [] }),
  ]);

  // Per offerteregel telt alleen de laatst gemelde stand.
  const laatsteStandPerRegel = new Map<string, { percentage: number | null; werkelijk_aantal: number | null }>();
  for (const v of voortgangRows ?? []) {
    if (!laatsteStandPerRegel.has(v.offerte_regel_id)) {
      laatsteStandPerRegel.set(v.offerte_regel_id, { percentage: v.percentage, werkelijk_aantal: v.werkelijk_aantal });
    }
  }

  return {
    project,
    groepen: groepenMetRegels,
    medewerkers: medewerkers ?? [],
    datum,
    bestaandeWerkbon: werkbon
      ? {
          id: werkbon.id,
          opmerking: werkbon.opmerking,
          aanwezigheid: (werkbon.werkbon_aanwezigheid ?? []).map((a: { medewerker_id: string; dagdeel: Dagdeel }) => ({
            medewerker_id: a.medewerker_id,
            dagdeel: a.dagdeel,
          })),
          fotos: werkbon.fotos ?? [],
        }
      : null,
    standen: Array.from(laatsteStandPerRegel.entries()).map(([offerte_regel_id, s]) => ({
      offerte_regel_id,
      ...s,
    })),
    uren: urenRows ?? [],
  };
}
