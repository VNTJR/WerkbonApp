import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { importeerOfferteProject } from "../lib/import/importeerOfferteProject";
import type { BegrotingRegelInput, ImportInput } from "../lib/import/types";

interface CsvRegel {
  csv_regel: number;
  ruimte: string;
  fase: string;
  deelproject: string;
  type: string;
  omschrijving: string;
  aantal: number;
  eenheid: string;
  ink_prijs: number;
  verk_prijs: number;
}

function parseCsv(pad: string): CsvRegel[] {
  const tekst = readFileSync(pad, "utf-8").replace(/^﻿/, ""); // BOM eraf
  const regels = tekst.split("\n").map((r) => r.trim()).filter(Boolean);
  const [, ...dataRegels] = regels; // eerste regel is de kopregel (csv_regel = 1)

  const result: CsvRegel[] = [];
  dataRegels.forEach((regel, i) => {
    const csvRegelNummer = i + 2; // kopregel = 1, dus eerste dataregel = 2
    if (regel.startsWith('"EINDTOTAAL"')) return; // geen echte calculatieregel

    const velden = regel.split(";").map((v) => v.replace(/^"|"$/g, ""));
    const [ruimte, fase, deelproject, type, omschrijving, aantal, eenheid, , inkPrijs, verkPrijs] = velden;

    result.push({
      csv_regel: csvRegelNummer,
      ruimte,
      fase,
      deelproject,
      type,
      omschrijving,
      aantal: parseFloat(aantal.replace(",", ".")),
      eenheid,
      ink_prijs: parseFloat(inkPrijs.replace(",", ".")),
      verk_prijs: parseFloat(verkPrijs.replace(",", ".")),
    });
  });
  return result;
}

async function main() {
  const csvPad = new URL("../docs/testdata/calculatie_prins_bernhardlaan.csv", import.meta.url);
  const jsonPad = new URL("../docs/testdata/offerte_prins_bernhardlaan.json", import.meta.url);

  const csvRegels = parseCsv(csvPad.pathname);
  const csvByRegelnummer = new Map(csvRegels.map((r) => [r.csv_regel, r]));

  const json = JSON.parse(readFileSync(jsonPad.pathname, "utf-8"));

  const input: ImportInput = {
    project: {
      naam: json.project.naam,
      adres: json.project.adres,
      klantnaam: json.project.klantnaam,
      aanbetaling_bedrag: json.project.aanbetaling_bedrag,
      totaal_excl_btw: json.project.totaal_excl_btw,
    },
    groepen: json.groepen.map((groep: { pad: string; regels: Array<Record<string, unknown>> }) => ({
      pad: groep.pad,
      regels: groep.regels.map((regel) => {
        const csvRegelNummers = (regel.csv_regels as number[]) ?? [];
        const begroting: BegrotingRegelInput[] = csvRegelNummers.map((nr) => {
          const bron = csvByRegelnummer.get(nr);
          if (!bron) throw new Error(`CSV-regel ${nr} niet gevonden (verwezen vanuit "${regel.omschrijving}")`);
          return {
            ruimte: bron.ruimte,
            fase: bron.fase,
            deelproject: bron.deelproject,
            type: bron.type,
            omschrijving: bron.omschrijving,
            aantal: bron.aantal,
            eenheid: bron.eenheid,
            ink_prijs: bron.ink_prijs,
            verk_prijs: bron.verk_prijs,
            csv_regel: bron.csv_regel,
          };
        });
        return {
          omschrijving: regel.omschrijving,
          regelsoort: regel.regelsoort,
          bedrag: regel.bedrag,
          begroot_aantal: regel.begroot_aantal ?? null,
          eenheid: regel.eenheid ?? null,
          eenheidsprijs: regel.eenheidsprijs ?? null,
          begroting,
        };
      }),
    })),
  };

  const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    db: { schema: "werkbon" },
  });

  const rapport = await importeerOfferteProject(supabase, input);

  // Dekkingscontrole die alleen de testadapter kan doen: elke regel uit de
  // bron-CSV moet precies één keer zijn gebruikt.
  const gebruikt = new Set(
    input.groepen.flatMap((g) => g.regels.flatMap((r) => r.begroting.map((b) => b.csv_regel)))
  );
  const nietGebruikt = csvRegels.filter((r) => !gebruikt.has(r.csv_regel));
  if (nietGebruikt.length > 0) {
    rapport.afwijkingen.push(
      `${nietGebruikt.length} CSV-regel(s) niet gekoppeld aan een offerteregel: ${nietGebruikt.map((r) => r.csv_regel).join(", ")}`
    );
  }

  console.log("=== Import Prins Bernhardlaan 5 ===");
  console.log(`project_id:            ${rapport.project_id}`);
  console.log(`groepen:                ${rapport.aantal_groepen}`);
  console.log(`offerteregels:          ${rapport.aantal_offerte_regels}`);
  console.log(`begrotingsregels:       ${rapport.aantal_begroting_regels}`);
  console.log(`CSV-regels (excl. kop): ${csvRegels.length}`);

  console.log("\n=== §7-controles ===");
  if (rapport.afwijkingen.length === 0) {
    console.log("Geen afwijkingen gevonden -- alle controles groen.");
  } else {
    for (const a of rapport.afwijkingen) console.log(`AFWIJKING: ${a}`);
  }

  console.log("\n=== Bekende onvolkomenheden in de bron-calculatie (niet gecorrigeerd, puur ter info) ===");
  console.log("- Arbeidsregels (Type Medewerker) staan op eenheid 'st' i.p.v. 'uur'.");
  console.log("- Sommige materiaalregels bevatten ook arbeid (bv. diamantboring Ø80).");
  console.log("- Onderaanneming (vloerverwarming EcoTherm, stucwerk) staat als Type Materiaal.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
