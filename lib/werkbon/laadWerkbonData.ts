import type { SupabaseClient } from "@supabase/supabase-js";
import { datumNDagenTerug, vandaagNL } from "@/lib/datum";
import type { Dagdeel, OfferteGroepRow, WerkbonData } from "./types";

type WerkbonClient = SupabaseClient<any, any, any>;

const MAX_DAGEN_TERUG = 14;

export async function laadWerkbonData(supabase: WerkbonClient, projectId: string, gevraagdeDatum?: string): Promise<WerkbonData> {
  const vandaag = vandaagNL();
  const minDatum = datumNDagenTerug(MAX_DAGEN_TERUG);
  const maxDatum = vandaag;
  // Buiten het toegestane bereik -- gewoon terugvallen op vandaag i.p.v. een fout te tonen.
  const datum = gevraagdeDatum && gevraagdeDatum >= minDatum && gevraagdeDatum <= maxDatum ? gevraagdeDatum : vandaag;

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

  const [{ data: werkbon }, { data: vorigeWerkbonRow }] = await Promise.all([
    supabase
      .from("werkbonnen")
      .select("id, opmerking, werkbon_aanwezigheid(medewerker_id, dagdeel), fotos(id, opslagpad)")
      .eq("project_id", projectId)
      .eq("datum", datum)
      .maybeSingle(),
    supabase
      .from("werkbonnen")
      .select("id, datum, werkbon_aanwezigheid(medewerker_id, dagdeel)")
      .eq("project_id", projectId)
      .lt("datum", datum)
      .order("datum", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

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

  let vorigeWerkbon: WerkbonData["vorigeWerkbon"] = null;
  if (vorigeWerkbonRow) {
    const [{ data: vorigeVoortgang }, { data: vorigeUren }] = await Promise.all([
      supabase.from("voortgang").select("offerte_regel_id").eq("werkbon_id", vorigeWerkbonRow.id),
      supabase.from("uren").select("offerte_regel_id").eq("werkbon_id", vorigeWerkbonRow.id),
    ]);
    const geopendeRegelIds = Array.from(
      new Set([...(vorigeVoortgang ?? []).map((v) => v.offerte_regel_id), ...(vorigeUren ?? []).map((u) => u.offerte_regel_id)])
    );
    vorigeWerkbon = {
      datum: vorigeWerkbonRow.datum,
      aanwezigheid: (vorigeWerkbonRow.werkbon_aanwezigheid ?? []).map((a: { medewerker_id: string; dagdeel: Dagdeel }) => ({
        medewerker_id: a.medewerker_id,
        dagdeel: a.dagdeel,
      })),
      geopendeRegelIds,
    };
  }

  return {
    project,
    groepen: groepenMetRegels,
    medewerkers: medewerkers ?? [],
    datum,
    minDatum,
    maxDatum,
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
    vorigeWerkbon,
  };
}
