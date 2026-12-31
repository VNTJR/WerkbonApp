import type { SupabaseClient } from "@supabase/supabase-js";
import { vandaagNL, weekGrenzen } from "@/lib/datum";
import { isArbeidType } from "@/lib/werkbon/arbeidTypes";
import { aggregeer, type RegelInvoer } from "@/lib/berekeningen/voortgang";
import { MELDING_OPEN_STATUSSEN, SIGNAAL_GRENZEN } from "@/lib/berekeningen/config";
import { berekenSignalenVoorProject } from "./signalen";
import { SIGNAAL_PRIORITEIT, type MedewerkerWeekRegel, type ProjectRegel, type ProjectWeekRegel, type Signaal, type TotaalDashboardData } from "./types";

type WerkbonClient = SupabaseClient<any, any, any>;

export async function laadTotaalDashboardData(supabase: WerkbonClient, weekOffset: number): Promise<TotaalDashboardData> {
  const vandaag = vandaagNL();
  const { van, totEnMet, label } = weekGrenzen(weekOffset);
  const maandStart = vandaag.slice(0, 7) + "-01";

  const [
    { data: projecten },
    { data: medewerkers },
    { data: groepen },
    { data: regels },
    { data: begrotingRows },
    { data: voortgangRows },
    { data: urenRows },
    { data: werkbonnen },
    { data: aanwezigheidRows },
    { data: meldingen },
    { data: inkoopRows },
  ] = await Promise.all([
    supabase.from("projecten").select("id, naam, status").order("naam"),
    supabase.from("medewerkers_view").select("id, naam"),
    supabase.from("offerte_groepen").select("id, project_id"),
    supabase.from("offerte_regels_view").select("id, groep_id, regelsoort, arbeid").neq("regelsoort", "opslag"),
    supabase.from("begroting_regels_view").select("offerte_regel_id, aantal, type"),
    supabase.from("voortgang_kantoor_view").select("offerte_regel_id, percentage, gemeld_op").order("gemeld_op", { ascending: false }),
    supabase.from("uren_kantoor_view").select("offerte_regel_id, werkbon_id, medewerker_id, uren"),
    supabase.from("werkbonnen_kantoor_view").select("id, project_id, datum"),
    supabase.from("werkbon_aanwezigheid_kantoor_view").select("werkbon_id"),
    supabase.from("meldingen_kantoor_view").select("id, project_id, soort, status, gemeld_op"),
    supabase.from("inkoop_kantoor_view").select("id, project_id, bedrag_excl, leverancier_naam, created_at"),
  ]);

  const projectIdPerGroep = new Map((groepen ?? []).map((g) => [g.id, g.project_id]));
  const projectIdPerRegel = new Map<string, string>();
  const arbeidRegelIds = new Set<string>();
  for (const r of regels ?? []) {
    const projectId = projectIdPerGroep.get(r.groep_id);
    if (projectId) projectIdPerRegel.set(r.id, projectId);
    if (r.arbeid) arbeidRegelIds.add(r.id);
  }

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

  const datumPerWerkbon = new Map((werkbonnen ?? []).map((w) => [w.id, { projectId: w.project_id, datum: w.datum }]));

  const werkelijkeUrenPerRegel = new Map<string, number>();
  const urenPerWerkbon = new Map<string, number>();
  const urenPerMedewerkerInWeek = new Map<string, number>();
  const urenPerProjectInWeek = new Map<string, number>();
  let urenDezeWeekTotaal = 0;

  for (const u of urenRows ?? []) {
    werkelijkeUrenPerRegel.set(u.offerte_regel_id, (werkelijkeUrenPerRegel.get(u.offerte_regel_id) ?? 0) + Number(u.uren));
    urenPerWerkbon.set(u.werkbon_id, (urenPerWerkbon.get(u.werkbon_id) ?? 0) + Number(u.uren));

    const wb = datumPerWerkbon.get(u.werkbon_id);
    if (wb && wb.datum >= van && wb.datum <= totEnMet) {
      urenPerMedewerkerInWeek.set(u.medewerker_id, (urenPerMedewerkerInWeek.get(u.medewerker_id) ?? 0) + Number(u.uren));
      urenPerProjectInWeek.set(wb.projectId, (urenPerProjectInWeek.get(wb.projectId) ?? 0) + Number(u.uren));
      urenDezeWeekTotaal += Number(u.uren);
    }
  }

  const aanwezigeWerkbonIds = new Set((aanwezigheidRows ?? []).map((a) => a.werkbon_id));
  const werkbonnenZonderUrenPerProject = new Map<string, number>();
  for (const w of werkbonnen ?? []) {
    if (aanwezigeWerkbonIds.has(w.id) && (urenPerWerkbon.get(w.id) ?? 0) === 0) {
      werkbonnenZonderUrenPerProject.set(w.project_id, (werkbonnenZonderUrenPerProject.get(w.project_id) ?? 0) + 1);
    }
  }

  const laatsteWerkbonPerProject = new Map<string, string>();
  for (const w of werkbonnen ?? []) {
    const huidig = laatsteWerkbonPerProject.get(w.project_id);
    if (!huidig || w.datum > huidig) laatsteWerkbonPerProject.set(w.project_id, w.datum);
  }

  const openMeerwerkPerProject = new Map<string, number>();
  const gemeldeMeldingenDataPerProject = new Map<string, string[]>();
  let openMeerwerkmeldingenTotaal = 0;
  for (const m of meldingen ?? []) {
    if (m.soort !== "meerwerk") continue;
    if ((MELDING_OPEN_STATUSSEN as readonly string[]).includes(m.status)) {
      openMeerwerkPerProject.set(m.project_id, (openMeerwerkPerProject.get(m.project_id) ?? 0) + 1);
      openMeerwerkmeldingenTotaal++;
    }
    if (m.status === "gemeld") {
      if (!gemeldeMeldingenDataPerProject.has(m.project_id)) gemeldeMeldingenDataPerProject.set(m.project_id, []);
      gemeldeMeldingenDataPerProject.get(m.project_id)!.push(m.gemeld_op);
    }
  }

  const inkoopTotaalPerProject = new Map<string, number>();
  const inkoopOnvolledigPerProject = new Map<string, number>();
  let inkoopDezeMaandTotaal = 0;
  for (const i of inkoopRows ?? []) {
    inkoopTotaalPerProject.set(i.project_id, (inkoopTotaalPerProject.get(i.project_id) ?? 0) + Number(i.bedrag_excl ?? 0));
    if (i.leverancier_naam == null || i.bedrag_excl == null) {
      inkoopOnvolledigPerProject.set(i.project_id, (inkoopOnvolledigPerProject.get(i.project_id) ?? 0) + 1);
    }
    if (i.created_at >= maandStart) inkoopDezeMaandTotaal += Number(i.bedrag_excl ?? 0);
  }

  const regelsPerProject = new Map<string, RegelInvoer[]>();
  for (const regelId of arbeidRegelIds) {
    const projectId = projectIdPerRegel.get(regelId);
    if (!projectId) continue;
    if (!regelsPerProject.has(projectId)) regelsPerProject.set(projectId, []);
    regelsPerProject.get(projectId)!.push({
      begrootUren: begrootUrenPerRegel.get(regelId) ?? 0,
      voortgangPercentage: laatstePercentagePerRegel.get(regelId) ?? 0,
      werkelijkeUren: werkelijkeUrenPerRegel.get(regelId) ?? 0,
    });
  }

  const projectRegels: ProjectRegel[] = [];
  const alleSignalen: Signaal[] = [];
  let lopendeProjectenAantal = 0;

  for (const p of projecten ?? []) {
    if (p.status === "gepland" || p.status === "actief") lopendeProjectenAantal++;

    const resultaat = aggregeer(regelsPerProject.get(p.id) ?? []);
    const projectRegel: ProjectRegel = {
      id: p.id,
      naam: p.naam,
      status: p.status,
      resultaat,
      openMeerwerkAantal: openMeerwerkPerProject.get(p.id) ?? 0,
      inkoopTotaal: inkoopTotaalPerProject.get(p.id) ?? 0,
      laatsteWerkbonDatum: laatsteWerkbonPerProject.get(p.id) ?? null,
    };
    projectRegels.push(projectRegel);

    alleSignalen.push(
      ...berekenSignalenVoorProject({
        projectId: p.id,
        projectNaam: p.naam,
        status: p.status,
        resultaat,
        regels: regelsPerProject.get(p.id) ?? [],
        gemeldeMeldingenData: gemeldeMeldingenDataPerProject.get(p.id) ?? [],
        inkoopOnvolledigAantal: inkoopOnvolledigPerProject.get(p.id) ?? 0,
        werkbonnenZonderUrenAantal: werkbonnenZonderUrenPerProject.get(p.id) ?? 0,
        laatsteWerkbonDatum: projectRegel.laatsteWerkbonDatum,
        vandaag,
      })
    );
  }

  alleSignalen.sort((a, b) => SIGNAAL_PRIORITEIT[a.type] - SIGNAAL_PRIORITEIT[b.type]);

  const naamPerMedewerker = new Map((medewerkers ?? []).map((m) => [m.id, m.naam]));
  const perMedewerker: MedewerkerWeekRegel[] = Array.from(urenPerMedewerkerInWeek.entries())
    .map(([medewerkerId, uren]) => ({ medewerkerId, naam: naamPerMedewerker.get(medewerkerId) ?? "?", uren }))
    .sort((a, b) => b.uren - a.uren);

  const naamPerProject = new Map((projecten ?? []).map((p) => [p.id, p.naam]));
  const perProject: ProjectWeekRegel[] = Array.from(urenPerProjectInWeek.entries())
    .map(([projectId, uren]) => ({ projectId, projectNaam: naamPerProject.get(projectId) ?? "?", uren }))
    .sort((a, b) => b.uren - a.uren);

  return {
    cijfers: {
      lopendeProjecten: lopendeProjectenAantal,
      urenDezeWeek: urenDezeWeekTotaal,
      openMeerwerkmeldingen: openMeerwerkmeldingenTotaal,
      inkoopDezeMaandExclBtw: inkoopDezeMaandTotaal,
    },
    alleSignalen,
    projecten: projectRegels,
    week: { offset: weekOffset, label, perMedewerker, perProject, totaalUren: urenDezeWeekTotaal },
  };
}
