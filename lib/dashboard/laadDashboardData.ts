import type { SupabaseClient } from "@supabase/supabase-js";
import { isArbeidType } from "@/lib/werkbon/arbeidTypes";
import { aggregeer, type RegelInvoer } from "@/lib/berekeningen/voortgang";
import { MELDING_OPEN_STATUSSEN } from "@/lib/berekeningen/config";
import type { DashboardData, DashboardGroep, DashboardRegel } from "./types";

type WerkbonClient = SupabaseClient<any, any, any>;

export async function laadDashboardData(supabase: WerkbonClient, projectId: string): Promise<DashboardData> {
  const { data: project } = await supabase.from("projecten").select("id, naam").eq("id", projectId).single();
  if (!project) throw new Error("Project niet gevonden");

  const { data: groepen } = await supabase
    .from("offerte_groepen")
    .select("id, pad, ruimte, fase, deelproject, volgorde")
    .eq("project_id", projectId)
    .order("volgorde");

  const { data: regels } = await supabase
    .from("offerte_regels_view")
    .select("id, groep_id, omschrijving, regelsoort, arbeid, volgorde")
    .neq("regelsoort", "opslag")
    .order("volgorde");

  const regelsVanProject = (regels ?? []).filter((r) => (groepen ?? []).some((g) => g.id === r.groep_id));
  const regelIds = regelsVanProject.map((r) => r.id);

  const [
    { data: begrotingRows },
    { data: voortgangRows },
    { data: urenRows },
    { data: meldingenVanProject },
    { data: inkoopRows },
    { data: werkbonnenVanProject },
  ] = await Promise.all([
    regelIds.length > 0
      ? supabase.from("begroting_regels_view").select("offerte_regel_id, aantal, type").in("offerte_regel_id", regelIds)
      : Promise.resolve({ data: [] as { offerte_regel_id: string; aantal: number | null; type: string | null }[] }),
    regelIds.length > 0
      ? supabase.from("voortgang").select("offerte_regel_id, percentage, werkelijk_aantal, gemeld_op").in("offerte_regel_id", regelIds).order("gemeld_op", { ascending: false })
      : Promise.resolve({ data: [] as { offerte_regel_id: string; percentage: number | null; werkelijk_aantal: number | null; gemeld_op: string }[] }),
    regelIds.length > 0
      ? supabase.from("uren").select("offerte_regel_id, werkbon_id, uren").in("offerte_regel_id", regelIds)
      : Promise.resolve({ data: [] as { offerte_regel_id: string; werkbon_id: string; uren: number }[] }),
    supabase.from("meldingen_view").select("id, status").eq("project_id", projectId).eq("soort", "meerwerk"),
    supabase.from("inkoop").select("bedrag_excl").eq("project_id", projectId),
    supabase.from("werkbonnen").select("id, werkbon_aanwezigheid(medewerker_id)").eq("project_id", projectId),
  ]);

  const begrootUrenPerRegel = new Map<string, number>();
  for (const b of begrotingRows ?? []) {
    if (!isArbeidType(b.type) || b.aantal == null) continue;
    begrootUrenPerRegel.set(b.offerte_regel_id, (begrootUrenPerRegel.get(b.offerte_regel_id) ?? 0) + b.aantal);
  }

  const laatsteStandPerRegel = new Map<string, { percentage: number | null; werkelijk_aantal: number | null }>();
  for (const v of voortgangRows ?? []) {
    if (!laatsteStandPerRegel.has(v.offerte_regel_id)) {
      laatsteStandPerRegel.set(v.offerte_regel_id, { percentage: v.percentage, werkelijk_aantal: v.werkelijk_aantal });
    }
  }

  const werkelijkeUrenPerRegel = new Map<string, number>();
  const urenPerWerkbon = new Map<string, number>();
  for (const u of urenRows ?? []) {
    werkelijkeUrenPerRegel.set(u.offerte_regel_id, (werkelijkeUrenPerRegel.get(u.offerte_regel_id) ?? 0) + Number(u.uren));
    urenPerWerkbon.set(u.werkbon_id, (urenPerWerkbon.get(u.werkbon_id) ?? 0) + Number(u.uren));
  }

  const meldingIds = (meldingenVanProject ?? []).map((m) => m.id);
  let regieUrenMeerwerk = 0;
  if (meldingIds.length > 0) {
    const { data: regieRows } = await supabase.from("regie").select("melding_id, uren").in("melding_id", meldingIds);
    regieUrenMeerwerk = (regieRows ?? []).reduce((s, r) => s + Number(r.uren), 0);
  }
  const openMeerwerkAantal = (meldingenVanProject ?? []).filter((m) =>
    (MELDING_OPEN_STATUSSEN as readonly string[]).includes(m.status)
  ).length;

  const totaalInkoop = (inkoopRows ?? []).reduce((s, i) => s + Number(i.bedrag_excl ?? 0), 0);

  // Iemand was aanwezig op een werkbon, maar er zijn in diezelfde werkbon
  // geen uren geboekt -- vermoedelijk vergeten in te vullen.
  const urenOntbrekenWaarschuwing = (werkbonnenVanProject ?? []).some(
    (w: { id: string; werkbon_aanwezigheid: { medewerker_id: string }[] }) =>
      (w.werkbon_aanwezigheid ?? []).length > 0 && (urenPerWerkbon.get(w.id) ?? 0) === 0
  );

  function naarRegelInvoer(r: { id: string }): RegelInvoer {
    return {
      begrootUren: begrootUrenPerRegel.get(r.id) ?? 0,
      voortgangPercentage: laatsteStandPerRegel.get(r.id)?.percentage ?? 0,
      werkelijkeUren: werkelijkeUrenPerRegel.get(r.id) ?? 0,
    };
  }

  const dashboardGroepen: DashboardGroep[] = (groepen ?? [])
    .map((g) => {
      const regelsInGroep: DashboardRegel[] = regelsVanProject
        .filter((r) => r.groep_id === g.id && r.arbeid) // alleen arbeidsregels zijn zinvol voor % en uren
        .map((r) => ({
          id: r.id,
          omschrijving: r.omschrijving,
          arbeid: r.arbeid,
          percentage: laatsteStandPerRegel.get(r.id)?.percentage ?? null,
          begrootUren: begrootUrenPerRegel.get(r.id) ?? 0,
          werkelijkeUren: werkelijkeUrenPerRegel.get(r.id) ?? 0,
        }));

      return {
        id: g.id,
        label: g.deelproject ?? g.fase ?? g.ruimte,
        regels: regelsInGroep,
        resultaat: aggregeer(regelsInGroep.map(naarRegelInvoer)),
      };
    })
    .filter((g) => g.regels.length > 0);

  const alleArbeidsregels = dashboardGroepen.flatMap((g) => g.regels);

  return {
    project,
    groepen: dashboardGroepen,
    resultaat: aggregeer(alleArbeidsregels.map(naarRegelInvoer)),
    regieUrenMeerwerk,
    openMeerwerkAantal,
    totaalInkoop,
    urenOntbrekenWaarschuwing,
  };
}
