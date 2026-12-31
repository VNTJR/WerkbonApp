import type { SupabaseClient } from "@supabase/supabase-js";
import { datumLabel } from "@/lib/datum";
import type { InboxData, InboxItem } from "./types";

type WerkbonClient = SupabaseClient<any, any, any>;

function fmtEuroNL(n: number): string {
  return n.toLocaleString("nl-NL", { style: "currency", currency: "EUR" });
}

const MELDING_SOORT_TITEL: Record<string, string> = {
  meerwerk: "Meerwerk",
  minderwerk: "Minderwerk",
  blokkade: "Blokkade",
};

export async function laadInboxData(supabase: WerkbonClient): Promise<InboxData> {
  // De *_kantoor_view-views (migratie 0008) filteren zichzelf op rol --
  // "veld" krijgt hier altijd 0 rijen van terug, ook bij een directe
  // API-aanroep die de /kantoor-redirect omzeilt. Een PostgREST-embed kan
  // niet automatisch gedetecteerd worden vanaf een view (zelfde beperking
  // als eerder bij statushistorie), dus werkbonnen + aanwezigheid worden
  // apart opgehaald en hieronder handmatig samengevoegd; inkoop_kantoor_view
  // heeft de leverancier-naam al ingebakken i.p.v. een embed.
  const [
    { data: projecten },
    { data: leveranciers },
    { data: medewerkers },
    { data: groepen },
    { data: regels },
    { data: werkbonnen },
    { data: aanwezigheidRaw },
    { data: meldingen },
    { data: inkoopRaw },
    { data: fotos },
    { data: voortgangRaw },
    { data: urenRaw },
  ] = await Promise.all([
    supabase.from("projecten").select("id, naam").order("naam"),
    supabase.from("leveranciers").select("id, naam").eq("actief", true).order("naam"),
    supabase.from("medewerkers_view").select("id, naam"),
    supabase.from("offerte_groepen").select("id, pad, ruimte, fase, deelproject"),
    supabase.from("offerte_regels_view").select("id, omschrijving, regelsoort, eenheid"),
    supabase
      .from("werkbonnen_kantoor_view")
      .select("id, project_id, datum, opmerking, status, created_at, ingediend_door")
      .order("created_at", { ascending: false }),
    supabase.from("werkbon_aanwezigheid_kantoor_view").select("werkbon_id, medewerker_id, dagdeel"),
    supabase
      .from("meldingen_kantoor_view")
      .select(
        "id, project_id, soort, offerte_groep_id, omschrijving, hoeveelheid, eenheid, opdracht_door, klant_geinformeerd, directe_uitvoering, afrekening, oorzaak, status, gemeld_door, gemeld_op"
      )
      .order("gemeld_op", { ascending: false }),
    supabase
      .from("inkoop_kantoor_view")
      .select(
        "id, project_id, documentsoort, nummer, bedrag_excl, koppelsoort, offerte_groep_id, melding_id, status, geregistreerd_door, created_at, leverancier_id, leverancier_naam"
      )
      .order("created_at", { ascending: false }),
    supabase.from("fotos_kantoor_view").select("id, opslagpad, werkbon_id, melding_id, inkoop_id"),
    supabase.from("voortgang_kantoor_view").select("werkbon_id, offerte_regel_id, percentage, werkelijk_aantal"),
    supabase.from("uren_kantoor_view").select("werkbon_id, medewerker_id, offerte_regel_id, uren"),
  ]);

  const aanwezigheidPerWerkbon = new Map<string, { medewerker_id: string; dagdeel: string }[]>();
  for (const a of aanwezigheidRaw ?? []) {
    if (!aanwezigheidPerWerkbon.has(a.werkbon_id)) aanwezigheidPerWerkbon.set(a.werkbon_id, []);
    aanwezigheidPerWerkbon.get(a.werkbon_id)!.push({ medewerker_id: a.medewerker_id, dagdeel: a.dagdeel });
  }

  const naamPerMedewerker = new Map((medewerkers ?? []).map((m) => [m.id, m.naam]));
  const naamPerProject = new Map((projecten ?? []).map((p) => [p.id, p.naam]));
  const labelPerGroep = new Map((groepen ?? []).map((g) => [g.id, g.deelproject ?? g.fase ?? g.ruimte]));
  const omschrijvingPerRegel = new Map((regels ?? []).map((r) => [r.id, r.omschrijving]));

  const voortgangPerWerkbon = new Map<string, string[]>();
  for (const v of voortgangRaw ?? []) {
    if (!voortgangPerWerkbon.has(v.werkbon_id)) voortgangPerWerkbon.set(v.werkbon_id, []);
    const omschrijving = omschrijvingPerRegel.get(v.offerte_regel_id) ?? "?";
    const waarde = v.percentage != null ? `${v.percentage}%` : v.werkelijk_aantal != null ? `${v.werkelijk_aantal}` : "—";
    voortgangPerWerkbon.get(v.werkbon_id)!.push(`${omschrijving}: ${waarde}`);
  }

  const urenPerWerkbon = new Map<string, string[]>();
  for (const u of urenRaw ?? []) {
    if (!urenPerWerkbon.has(u.werkbon_id)) urenPerWerkbon.set(u.werkbon_id, []);
    const omschrijving = omschrijvingPerRegel.get(u.offerte_regel_id) ?? "?";
    const naam = naamPerMedewerker.get(u.medewerker_id) ?? "?";
    urenPerWerkbon.get(u.werkbon_id)!.push(`${naam} · ${omschrijving}: ${u.uren} uur`);
  }

  const fotosPerWerkbon = new Map<string, { id: string; opslagpad: string }[]>();
  const fotosPerMelding = new Map<string, { id: string; opslagpad: string }[]>();
  const fotosPerInkoop = new Map<string, { id: string; opslagpad: string }[]>();
  for (const f of fotos ?? []) {
    if (f.werkbon_id) {
      if (!fotosPerWerkbon.has(f.werkbon_id)) fotosPerWerkbon.set(f.werkbon_id, []);
      fotosPerWerkbon.get(f.werkbon_id)!.push({ id: f.id, opslagpad: f.opslagpad });
    }
    if (f.melding_id) {
      if (!fotosPerMelding.has(f.melding_id)) fotosPerMelding.set(f.melding_id, []);
      fotosPerMelding.get(f.melding_id)!.push({ id: f.id, opslagpad: f.opslagpad });
    }
    if (f.inkoop_id) {
      if (!fotosPerInkoop.has(f.inkoop_id)) fotosPerInkoop.set(f.inkoop_id, []);
      fotosPerInkoop.get(f.inkoop_id)!.push({ id: f.id, opslagpad: f.opslagpad });
    }
  }

  const items: InboxItem[] = [];

  for (const w of werkbonnen ?? []) {
    const aanwezigen = (aanwezigheidPerWerkbon.get(w.id) ?? [])
      .map((a) => `${naamPerMedewerker.get(a.medewerker_id) ?? "?"}${a.dagdeel === "half" ? " (½)" : ""}`)
      .join(", ");
    items.push({
      id: w.id,
      soort: "werkbon",
      titel: `Werkbon ${datumLabel(w.datum)}`,
      projectId: w.project_id,
      projectNaam: naamPerProject.get(w.project_id) ?? "?",
      door: naamPerMedewerker.get(w.ingediend_door) ?? "?",
      wanneer: w.created_at,
      status: w.status,
      velden: [
        { label: "Aanwezig", waarde: aanwezigen || "—" },
        { label: "Voortgang gemeld", waarde: (voortgangPerWerkbon.get(w.id) ?? []).join("\n") || "—" },
        { label: "Uren geboekt", waarde: (urenPerWerkbon.get(w.id) ?? []).join("\n") || "—" },
        { label: "Opmerking", waarde: w.opmerking || "—" },
      ],
      fotos: fotosPerWerkbon.get(w.id) ?? [],
      entiteit: "werkbon",
    });
  }

  for (const m of meldingen ?? []) {
    const velden = [];
    if (m.soort === "blokkade") {
      velden.push({ label: "Oorzaak", waarde: m.oorzaak ?? "—" });
      velden.push({ label: "Gevolg", waarde: m.omschrijving ?? "—" });
    } else {
      velden.push({ label: "Groep", waarde: m.offerte_groep_id ? labelPerGroep.get(m.offerte_groep_id) ?? "—" : "Buiten offerte" });
      velden.push({ label: "Hoeveelheid", waarde: m.hoeveelheid != null ? `${m.hoeveelheid} ${m.eenheid ?? ""}`.trim() : "—" });
      velden.push({ label: "Opdracht door", waarde: m.opdracht_door ?? "—" });
      velden.push({ label: "Klant geïnformeerd", waarde: m.klant_geinformeerd ? "Ja" : "Nee" });
      if (m.directe_uitvoering) velden.push({ label: "Direct uitgevoerd", waarde: m.afrekening === "regie" ? "Ja, regie" : "Ja, vaste prijs" });
    }
    items.push({
      id: m.id,
      soort: m.soort,
      titel: `${MELDING_SOORT_TITEL[m.soort]}: ${m.omschrijving || "(geen omschrijving)"}`.slice(0, 120),
      projectId: m.project_id,
      projectNaam: naamPerProject.get(m.project_id) ?? "?",
      door: naamPerMedewerker.get(m.gemeld_door) ?? "?",
      wanneer: m.gemeld_op,
      status: m.status,
      velden,
      fotos: fotosPerMelding.get(m.id) ?? [],
      entiteit: "melding",
    });
  }

  for (const i of inkoopRaw ?? []) {
    const leverancierNaam = i.leverancier_naam ?? "Onbekende leverancier";
    const gekoppeldAan = i.koppelsoort === "groep"
      ? (i.offerte_groep_id ? labelPerGroep.get(i.offerte_groep_id) ?? "—" : "—")
      : i.koppelsoort === "melding"
        ? "Melding"
        : i.koppelsoort === "buiten_offerte"
          ? "Buiten offerte"
          : "Offerteregels";
    items.push({
      id: i.id,
      soort: "inkoop",
      titel: `${leverancierNaam}${i.nummer ? ` · ${i.nummer}` : ""}`,
      projectId: i.project_id,
      projectNaam: naamPerProject.get(i.project_id) ?? "?",
      door: naamPerMedewerker.get(i.geregistreerd_door) ?? "?",
      wanneer: i.created_at,
      status: i.status,
      labelOverride: i.leverancier_naam == null || i.bedrag_excl == null ? "Aanvullen" : undefined,
      inkoopAanvullen:
        i.leverancier_naam == null || i.bedrag_excl == null
          ? { leverancierId: i.leverancier_id, bedragExcl: i.bedrag_excl }
          : undefined,
      velden: [
        { label: "Documentsoort", waarde: i.documentsoort },
        { label: "Bedrag", waarde: i.bedrag_excl != null ? fmtEuroNL(Number(i.bedrag_excl)) + " excl. btw" : "—" },
        { label: "Gekoppeld aan", waarde: gekoppeldAan },
      ],
      fotos: fotosPerInkoop.get(i.id) ?? [],
      entiteit: "inkoop",
    });
  }

  items.sort((a, b) => new Date(b.wanneer).getTime() - new Date(a.wanneer).getTime());

  return {
    projecten: (projecten ?? []).map((p) => ({ id: p.id, naam: p.naam })),
    leveranciers: leveranciers ?? [],
    items,
  };
}
