import type { SupabaseClient } from "@supabase/supabase-js";
import type { InkoopData } from "./types";

type WerkbonClient = SupabaseClient<any, any, any>;

export async function laadInkoopData(supabase: WerkbonClient, projectId: string): Promise<InkoopData> {
  const [{ data: project }, { data: leveranciers }, { data: groepen }, { data: regels }, { data: meldingen }, { data: inkoopRaw }] =
    await Promise.all([
      supabase.from("projecten").select("id, naam").eq("id", projectId).single(),
      supabase.from("leveranciers").select("id, naam").eq("actief", true).order("naam"),
      supabase.from("offerte_groepen").select("id, pad, ruimte, fase, deelproject, volgorde").eq("project_id", projectId).order("volgorde"),
      supabase.from("offerte_regels_view").select("id, groep_id, omschrijving, volgorde").order("volgorde"),
      supabase.from("meldingen_view").select("id, omschrijving, soort").eq("project_id", projectId).order("gemeld_op", { ascending: false }),
      supabase
        .from("inkoop")
        .select("id, documentsoort, nummer, bedrag_excl, koppelsoort, status, created_at, leverancier_id, leveranciers(naam)")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false }),
    ]);

  if (!project) throw new Error("Project niet gevonden");

  const groepLabelPerId = new Map((groepen ?? []).map((g) => [g.id, g.deelproject ?? g.fase ?? g.ruimte]));
  const regelOpties = (regels ?? [])
    .filter((r) => groepLabelPerId.has(r.groep_id))
    .map((r) => ({ id: r.id, omschrijving: r.omschrijving, groepLabel: groepLabelPerId.get(r.groep_id)! }));

  const inkoopIds = (inkoopRaw ?? []).map((i) => i.id);
  const { data: koppelingen } = inkoopIds.length > 0
    ? await supabase.from("inkoop_regels").select("inkoop_id").in("inkoop_id", inkoopIds)
    : { data: [] as { inkoop_id: string }[] };

  const aantalPerInkoop = new Map<string, number>();
  for (const k of koppelingen ?? []) {
    aantalPerInkoop.set(k.inkoop_id, (aantalPerInkoop.get(k.inkoop_id) ?? 0) + 1);
  }

  return {
    project,
    leveranciers: leveranciers ?? [],
    groepen: (groepen ?? []).map((g) => ({ id: g.id, label: g.deelproject ?? g.fase ?? g.ruimte })),
    regels: regelOpties,
    meldingen: meldingen ?? [],
    inkoopLijst: (inkoopRaw ?? []).map((i) => ({
      id: i.id,
      documentsoort: i.documentsoort,
      leverancier_id: i.leverancier_id,
      leverancier_naam: (i.leveranciers as unknown as { naam: string } | null)?.naam ?? null,
      nummer: i.nummer,
      bedrag_excl: i.bedrag_excl,
      koppelsoort: i.koppelsoort,
      status: i.status,
      created_at: i.created_at,
      aantal_gekoppelde_regels: aantalPerInkoop.get(i.id) ?? 0,
    })),
  };
}
