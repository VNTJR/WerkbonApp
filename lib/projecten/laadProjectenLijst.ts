import type { SupabaseClient } from "@supabase/supabase-js";
import { isArbeidType } from "@/lib/werkbon/arbeidTypes";
import { aggregeer, type RegelInvoer } from "@/lib/berekeningen/voortgang";
import { MELDING_OPEN_STATUSSEN } from "@/lib/berekeningen/config";
import type { ProjectenLijstRij } from "./types";

type WerkbonClient = SupabaseClient<any, any, any>;

/**
 * Voor de projectenlijst -- ALLE rollen (ook "veld") mogen dit zien, dus
 * bewust de gewone (niet rol-afgeschermde) tabellen/views, zelfde als
 * waar een medewerker nu al op het werkbon-scherm zelf bij kan.
 */
export async function laadProjectenLijst(supabase: WerkbonClient): Promise<ProjectenLijstRij[]> {
  const [
    { data: projecten },
    { data: groepen },
    { data: regels },
    { data: begrotingRows },
    { data: voortgangRows },
    { data: urenRows },
    { data: werkbonnen },
    { data: meldingen },
  ] = await Promise.all([
    supabase.from("projecten").select("id, naam, adres, status").order("naam"),
    supabase.from("offerte_groepen").select("id, project_id"),
    supabase.from("offerte_regels_view").select("id, groep_id, regelsoort, arbeid").neq("regelsoort", "opslag"),
    supabase.from("begroting_regels_view").select("offerte_regel_id, aantal, type"),
    supabase.from("voortgang").select("offerte_regel_id, percentage, gemeld_op").order("gemeld_op", { ascending: false }),
    supabase.from("uren").select("offerte_regel_id, uren"),
    supabase.from("werkbonnen").select("id, project_id, datum"),
    supabase.from("meldingen_view").select("project_id, soort, status"),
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

  const werkelijkeUrenPerRegel = new Map<string, number>();
  for (const u of urenRows ?? []) {
    werkelijkeUrenPerRegel.set(u.offerte_regel_id, (werkelijkeUrenPerRegel.get(u.offerte_regel_id) ?? 0) + Number(u.uren));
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

  const laatsteWerkbonPerProject = new Map<string, string>();
  for (const w of werkbonnen ?? []) {
    const huidig = laatsteWerkbonPerProject.get(w.project_id);
    if (!huidig || w.datum > huidig) laatsteWerkbonPerProject.set(w.project_id, w.datum);
  }

  const openMeerwerkPerProject = new Map<string, number>();
  for (const m of meldingen ?? []) {
    if (m.soort !== "meerwerk") continue;
    if ((MELDING_OPEN_STATUSSEN as readonly string[]).includes(m.status)) {
      openMeerwerkPerProject.set(m.project_id, (openMeerwerkPerProject.get(m.project_id) ?? 0) + 1);
    }
  }

  return (projecten ?? []).map((p) => {
    const resultaat = aggregeer(regelsPerProject.get(p.id) ?? []);
    return {
      id: p.id,
      naam: p.naam,
      adres: p.adres,
      status: p.status,
      voortgangPercentage: resultaat.voortgangPercentage,
      openMeerwerkAantal: openMeerwerkPerProject.get(p.id) ?? 0,
      laatsteWerkbonDatum: laatsteWerkbonPerProject.get(p.id) ?? null,
    };
  });
}
