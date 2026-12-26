import type { SupabaseClient } from "@supabase/supabase-js";

type WerkbonClient = SupabaseClient<any, any, any>;
import { parsePad } from "./parsePad";
import type { ImportInput, ImportRapport } from "./types";

const MARGE = 0.01; // floating-point-tolerantie bij bedragvergelijkingen

// Calculatie-regeltypes die als "arbeid" tellen in werkbon (bevestigd door
// Niels, zie docs/PLAN-teamleader-n8n.md punt 4): Medewerker, Onderaannemer,
// Verrekenpost (nieuw type in Calculatie VBG) en Verzamelpost (nieuw type --
// arbeid+materiaal in één prijs, bv. vloerverwarming, meterkasten). Inhuur en
// Ondernemersloon zijn op verzoek uit de keuzelijst in Calculatie VBG gehaald
// en tellen hier dus ook niet meer mee; "arbeid (oud)" (legacy "labor")
// blijft uit voorzorg wel meetellen voor eventuele oude calculatieregels.
// Een offerteregel is alleen "arbeid" als ZIJN begroting uitsluitend uit deze
// typen bestaat -- combineert hij arbeid met materiaal/materieel, dan telt
// hij niet mee (voortgang/uren worden dan niet getoond).
const ARBEID_TYPES = new Set(["medewerker", "onderaannemer", "verrekenpost", "verzamelpost", "arbeid (oud)"]);

function isArbeidsregel(begroting: ImportInput["groepen"][number]["regels"][number]["begroting"]): boolean {
  return begroting.length > 0 && begroting.every((b) => b.type != null && ARBEID_TYPES.has(b.type.toLowerCase()));
}

/**
 * Importeert een project + offerte (groepen/regels) + bevroren begroting uit
 * een gestructureerd object. Herbruikbaar voor zowel de testproject-import
 * (CSV + JSON) als een latere n8n-workflow ("deal gewonnen" in Teamleader) --
 * die roept dezelfde functie aan met al-opgeloste calculatieregels i.p.v.
 * csv_regel-verwijzingen.
 *
 * Rapporteert afwijkingen in plaats van te stoppen (zie bouwopdracht §7).
 */
export async function importeerOfferteProject(
  supabase: WerkbonClient,
  input: ImportInput
): Promise<ImportRapport> {
  const afwijkingen: string[] = [];

  const { data: project, error: projectErr } = await supabase
    .from("projecten")
    .insert({
      naam: input.project.naam,
      status: input.project.status ?? "actief",
      adres: input.project.adres ?? null,
      klantnaam: input.project.klantnaam ?? null,
      teamleader_deal_id: input.project.teamleader_deal_id ?? null,
      teamleader_quotation_id: input.project.teamleader_quotation_id ?? null,
      calculatie_ref: input.project.calculatie_ref ?? null,
      aanbetaling_bedrag: input.project.aanbetaling_bedrag ?? 0,
    })
    .select("id")
    .single();

  if (projectErr || !project) {
    throw new Error(`Project aanmaken mislukt: ${projectErr?.message}`);
  }
  const projectId: string = project.id;

  let aantalOfferteRegels = 0;
  let aantalBegrotingRegels = 0;
  let somVerkoopbedrag = 0;
  const gezieneCsvRegels = new Map<number, string>(); // csv_regel -> omschrijving offerteregel (voor duplicaat-check)

  for (const [groepIndex, groep] of input.groepen.entries()) {
    const { ruimte, fase, deelproject } = parsePad(groep.pad);

    const { data: groepRow, error: groepErr } = await supabase
      .from("offerte_groepen")
      .insert({
        project_id: projectId,
        pad: groep.pad,
        ruimte,
        fase,
        deelproject,
        volgorde: groepIndex,
      })
      .select("id")
      .single();

    if (groepErr || !groepRow) {
      afwijkingen.push(`Groep "${groep.pad}" aanmaken mislukt: ${groepErr?.message}`);
      continue;
    }

    for (const [regelIndex, regel] of groep.regels.entries()) {
      const { data: regelRow, error: regelErr } = await supabase
        .from("offerte_regels")
        .insert({
          groep_id: groepRow.id,
          omschrijving: regel.omschrijving,
          regelsoort: regel.regelsoort,
          verkoopbedrag: regel.bedrag,
          begroot_aantal: regel.begroot_aantal ?? null,
          eenheid: regel.eenheid ?? null,
          eenheidsprijs: regel.eenheidsprijs ?? null,
          teamleader_line_ref: regel.teamleader_line_ref ?? null,
          volgorde: regelIndex,
          arbeid: isArbeidsregel(regel.begroting),
        })
        .select("id")
        .single();

      if (regelErr || !regelRow) {
        afwijkingen.push(`Offerteregel "${regel.omschrijving}" aanmaken mislukt: ${regelErr?.message}`);
        continue;
      }

      aantalOfferteRegels++;
      somVerkoopbedrag += regel.bedrag;

      let somVerkooptotaalBegroting = 0;

      for (const bg of regel.begroting) {
        const { error: bgErr } = await supabase.from("begroting_regels").insert({
          project_id: projectId,
          offerte_regel_id: regelRow.id,
          ruimte: bg.ruimte ?? null,
          fase: bg.fase ?? null,
          deelproject: bg.deelproject ?? null,
          type: bg.type ?? null,
          omschrijving: bg.omschrijving ?? null,
          aantal: bg.aantal ?? null,
          eenheid: bg.eenheid ?? null,
          ink_prijs: bg.ink_prijs ?? null,
          verk_prijs: bg.verk_prijs ?? null,
          csv_regel: bg.csv_regel ?? null,
        });

        if (bgErr) {
          afwijkingen.push(`Begrotingsregel onder "${regel.omschrijving}" aanmaken mislukt: ${bgErr.message}`);
          continue;
        }

        aantalBegrotingRegels++;
        somVerkooptotaalBegroting += (bg.aantal ?? 0) * (bg.verk_prijs ?? 0);

        if (bg.csv_regel != null) {
          const eerder = gezieneCsvRegels.get(bg.csv_regel);
          if (eerder) {
            afwijkingen.push(
              `CSV-regel ${bg.csv_regel} is aan meer dan één offerteregel gekoppeld: "${eerder}" en "${regel.omschrijving}"`
            );
          } else {
            gezieneCsvRegels.set(bg.csv_regel, regel.omschrijving);
          }
        }
      }

      if (regel.regelsoort !== "opslag" && regel.begroting.length > 0) {
        const verschil = Math.abs(somVerkooptotaalBegroting - regel.bedrag);
        if (verschil > MARGE) {
          afwijkingen.push(
            `Offerteregel "${regel.omschrijving}": som verkooptotalen begroting (${somVerkooptotaalBegroting.toFixed(2)}) ` +
              `wijkt af van het offertebedrag (${regel.bedrag.toFixed(2)})`
          );
        }
      }
    }
  }

  if (input.project.totaal_excl_btw != null) {
    const verschil = Math.abs(somVerkoopbedrag - input.project.totaal_excl_btw);
    if (verschil > MARGE) {
      afwijkingen.push(
        `Som van de offerteregels (${somVerkoopbedrag.toFixed(2)}) wijkt af van het offertetotaal ` +
          `(${input.project.totaal_excl_btw.toFixed(2)})`
      );
    }
  }

  return {
    project_id: projectId,
    aantal_groepen: input.groepen.length,
    aantal_offerte_regels: aantalOfferteRegels,
    aantal_begroting_regels: aantalBegrotingRegels,
    afwijkingen,
  };
}
