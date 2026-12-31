import type { SupabaseClient } from "@supabase/supabase-js";
import type { OnbekoppeldePost, SoortWerk } from "./types";

type WerkbonClient = SupabaseClient<any, any, any>;

export interface KoppelData {
  soortenWerk: SoortWerk[];
  onbekoppeldePosten: OnbekoppeldePost[];
}

/** Arbeidsposten die nog geen rij in offerte_regel_naslag hebben (ook niet als "uitgesloten"). */
export async function laadKoppelData(supabase: WerkbonClient): Promise<KoppelData> {
  const [{ data: soortenWerk }, { data: regels }, { data: groepen }, { data: projecten }, { data: koppelingen }] = await Promise.all([
    supabase.from("soorten_werk").select("id, naam").eq("actief", true).order("volgorde"),
    supabase.from("offerte_regels_view").select("id, groep_id, omschrijving, begroot_aantal, eenheid, arbeid").eq("arbeid", true),
    supabase.from("offerte_groepen").select("id, project_id, ruimte, fase, deelproject"),
    supabase.from("projecten").select("id, naam"),
    supabase.from("offerte_regel_naslag").select("offerte_regel_id"),
  ]);

  const gekoppeldeIds = new Set((koppelingen ?? []).map((k) => k.offerte_regel_id));
  const groepPerId = new Map((groepen ?? []).map((g) => [g.id, g]));
  const naamPerProject = new Map((projecten ?? []).map((p) => [p.id, p.naam]));

  const onbekoppeldePosten: OnbekoppeldePost[] = (regels ?? [])
    .filter((r) => !gekoppeldeIds.has(r.id))
    .map((r) => {
      const groep = groepPerId.get(r.groep_id);
      return {
        id: r.id,
        omschrijving: r.omschrijving,
        begrootAantal: r.begroot_aantal,
        eenheid: r.eenheid,
        projectNaam: groep ? naamPerProject.get(groep.project_id) ?? "?" : "?",
        groepLabel: groep ? groep.deelproject ?? groep.fase ?? groep.ruimte : "?",
      };
    });

  return { soortenWerk: soortenWerk ?? [], onbekoppeldePosten };
}
