import type { SupabaseClient } from "@supabase/supabase-js";
import { isArbeidType } from "@/lib/werkbon/arbeidTypes";
import { berekenNaslagOverzicht, type RuweNaslagRegel } from "./berekenOverzicht";
import type { NaslagEenheid, NaslagSoortOverzicht } from "./types";

type WerkbonClient = SupabaseClient<any, any, any>;

export async function laadNaslagOverzicht(supabase: WerkbonClient): Promise<NaslagSoortOverzicht[]> {
  const [
    { data: koppelingen },
    { data: soortenWerk },
    { data: projecten },
    { data: groepen },
    { data: regels },
    { data: begrotingRows },
    { data: voortgangRows },
    { data: urenRows },
  ] = await Promise.all([
    supabase.from("offerte_regel_naslag").select("offerte_regel_id, soort_werk_id, hoeveelheid, eenheid, uitgesloten, uitsluit_reden"),
    supabase.from("soorten_werk").select("id, naam"),
    supabase.from("projecten").select("id, naam"),
    supabase.from("offerte_groepen").select("id, project_id"),
    supabase.from("offerte_regels_view").select("id, groep_id, omschrijving, arbeid").eq("arbeid", true),
    supabase.from("begroting_regels_view").select("offerte_regel_id, aantal, type"),
    supabase.from("voortgang_kantoor_view").select("offerte_regel_id, percentage, gemeld_op").order("gemeld_op", { ascending: false }),
    supabase.from("uren_kantoor_view").select("offerte_regel_id, uren"),
  ]);

  if (!koppelingen || koppelingen.length === 0) return [];

  const naamPerSoort = new Map((soortenWerk ?? []).map((s) => [s.id, s.naam]));
  const naamPerProject = new Map((projecten ?? []).map((p) => [p.id, p.naam]));
  const projectIdPerGroep = new Map((groepen ?? []).map((g) => [g.id, g.project_id]));
  const omschrijvingPerRegel = new Map((regels ?? []).map((r) => [r.id, r.omschrijving]));
  const groepIdPerRegel = new Map((regels ?? []).map((r) => [r.id, r.groep_id]));

  const begrootUrenPerRegel = new Map<string, number>();
  for (const b of begrotingRows ?? []) {
    if (!isArbeidType(b.type) || b.aantal == null) continue;
    begrootUrenPerRegel.set(b.offerte_regel_id, (begrootUrenPerRegel.get(b.offerte_regel_id) ?? 0) + b.aantal);
  }

  const laatstePercentagePerRegel = new Map<string, number>();
  for (const v of voortgangRows ?? []) {
    if (!laatstePercentagePerRegel.has(v.offerte_regel_id) && v.percentage != null) {
      laatstePercentagePerRegel.set(v.offerte_regel_id, v.percentage);
    }
  }

  const werkelijkeUrenPerRegel = new Map<string, number>();
  for (const u of urenRows ?? []) {
    werkelijkeUrenPerRegel.set(u.offerte_regel_id, (werkelijkeUrenPerRegel.get(u.offerte_regel_id) ?? 0) + Number(u.uren));
  }

  const ruweRegels: RuweNaslagRegel[] = [];
  for (const k of koppelingen) {
    if (!k.soort_werk_id) continue; // puur uitgesloten zonder soort -- hoort niet in een overzicht per soort
    const groepId = groepIdPerRegel.get(k.offerte_regel_id);
    const projectId = groepId ? projectIdPerGroep.get(groepId) : undefined;
    if (!projectId) continue;

    ruweRegels.push({
      offerteRegelId: k.offerte_regel_id,
      omschrijving: omschrijvingPerRegel.get(k.offerte_regel_id) ?? "?",
      projectId,
      projectNaam: naamPerProject.get(projectId) ?? "?",
      soortWerkId: k.soort_werk_id,
      soortWerkNaam: naamPerSoort.get(k.soort_werk_id) ?? "?",
      begrootUren: begrootUrenPerRegel.get(k.offerte_regel_id) ?? 0,
      werkelijkeUren: werkelijkeUrenPerRegel.get(k.offerte_regel_id) ?? 0,
      percentage: laatstePercentagePerRegel.get(k.offerte_regel_id) ?? null,
      hoeveelheid: k.hoeveelheid,
      eenheid: k.eenheid as NaslagEenheid | null,
      uitgesloten: k.uitgesloten,
      uitsluitReden: k.uitsluit_reden,
    });
  }

  return berekenNaslagOverzicht(ruweRegels);
}
