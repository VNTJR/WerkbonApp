import { createClient } from "@supabase/supabase-js";
import { importeerOfferteProject } from "../lib/import/importeerOfferteProject";
import type { BegrotingRegelInput, ImportInput, OfferteRegelInput, Regelsoort } from "../lib/import/types";

/**
 * Eenmalige backfill: projecten die in Calculatie VBG al op status "gewonnen"
 * staan maar zijn aangemaakt vóór de koppelingstabel/Teamleader-automatisering
 * bestond, hebben geen koppelingsrij en kunnen dus niet via de normale "deal
 * gewonnen"-flow gevonden worden. Deze projecten importeren we rechtstreeks
 * uit Calculatie VBG's eigen calculatiedata (sections/phases/subProjects/
 * lines), met dezelfde samenvoegGroep-bundeling als de normale offerteflow --
 * zonder Teamleader-koppeling (teamleader_deal_id/quotation_id blijven leeg,
 * zoals ook bij het eerste testproject Prins Bernhardlaan).
 */

const LINE_TYPE_LABELS: Record<string, string> = {
  material: "Materiaal",
  labor: "Arbeid (oud)",
  labor_employee: "Medewerker",
  labor_hired: "Inhuur",
  labor_owner: "Ondernemersloon",
  equipment: "Materieel",
  subcontractor: "Onderaannemer",
  allowance: "Stelpost",
  settlement: "Verrekenpost",
  bundle: "Verzamelpost",
  other: "Overig",
};

function regelsoortVoorType(label: string): Regelsoort {
  if (label === "Verrekenpost") return "verrekenpost";
  if (label === "Stelpost") return "stelpost";
  return "normaal";
}

interface CalcLine {
  id: string;
  description: string;
  quantity: number;
  unit: string;
  lineType: string;
  purchasePrice: number;
  salesPrice: number;
  salesTotal: number;
  btwTarief?: 21 | 9;
  samenvoegGroep?: string;
  samenvoegTitel?: string;
}
interface CalcSubProject { id: string; name: string; lines: CalcLine[]; }
interface CalcPhase { id: string; name: string; subProjects: CalcSubProject[]; }
interface CalcSection { id: string; name: string; phases: CalcPhase[]; }
interface CalcProject {
  id: string; name: string; client: string; address: string;
  sections: CalcSection[];
  indirecteKostenPercent: number; winstPercent: number; risicoPercent: number; onvoorzienPercent: number;
}

function berekenOpslagen(salesTotal: number, akPct: number, winstPct: number, risicoPct: number, onvoorzienPct: number) {
  const algemeneKosten = salesTotal * (akPct / 100);
  const subtotaalNaAk = salesTotal + algemeneKosten;
  const winst = subtotaalNaAk * (winstPct / 100);
  const risico = subtotaalNaAk * (risicoPct / 100);
  const onvoorzien = subtotaalNaAk * (onvoorzienPct / 100);
  return { algemeneKosten, winst, risico, onvoorzien };
}

function bouwGroepen(project: CalcProject): ImportInput["groepen"] {
  const groepen: ImportInput["groepen"] = [];
  let salesTotal = 0;

  for (const section of project.sections) {
    for (const phase of section.phases) {
      for (const sp of phase.subProjects) {
        const lines = sp.lines.filter((l) => l.quantity !== 0);
        if (lines.length === 0) continue;

        const pad = [section.name, phase.name, sp.name].map((s) => s.trim()).join(" - ");
        const groepenPerSamenvoeg = new Map<string, CalcLine[]>();
        const losseLijnen: CalcLine[] = [];

        for (const line of lines) {
          salesTotal += line.salesTotal;
          if (line.samenvoegGroep) {
            const arr = groepenPerSamenvoeg.get(line.samenvoegGroep) ?? [];
            arr.push(line);
            groepenPerSamenvoeg.set(line.samenvoegGroep, arr);
          } else {
            losseLijnen.push(line);
          }
        }

        const regels: OfferteRegelInput[] = [];

        for (const line of losseLijnen) {
          const typeLabel = LINE_TYPE_LABELS[line.lineType] ?? "Overig";
          regels.push({
            omschrijving: line.description,
            regelsoort: regelsoortVoorType(typeLabel),
            bedrag: line.salesTotal,
            begroot_aantal: line.quantity,
            eenheid: line.unit,
            eenheidsprijs: line.salesPrice,
            begroting: [
              {
                ruimte: section.name.trim(), fase: phase.name.trim(), deelproject: sp.name.trim(),
                type: typeLabel, omschrijving: line.description,
                aantal: line.quantity, eenheid: line.unit,
                ink_prijs: line.purchasePrice, verk_prijs: line.salesPrice,
              },
            ],
          });
        }

        for (const [, groepLines] of groepenPerSamenvoeg) {
          const titel = groepLines.find((l) => l.samenvoegTitel)?.samenvoegTitel ?? groepLines[0].description;
          const bedrag = groepLines.reduce((s, l) => s + l.salesTotal, 0);
          const typeLabels = new Set(groepLines.map((l) => LINE_TYPE_LABELS[l.lineType] ?? "Overig"));
          // Bij een gemengde groep (bv. Verrekenpost + Materiaal) geen van
          // beide aannemen -- gewoon "normaal", net als elke bundle/mix-regel.
          const regelsoort: Regelsoort = typeLabels.size === 1 ? regelsoortVoorType([...typeLabels][0]) : "normaal";

          const begroting: BegrotingRegelInput[] = groepLines.map((l) => ({
            ruimte: section.name.trim(), fase: phase.name.trim(), deelproject: sp.name.trim(),
            type: LINE_TYPE_LABELS[l.lineType] ?? "Overig", omschrijving: l.description,
            aantal: l.quantity, eenheid: l.unit,
            ink_prijs: l.purchasePrice, verk_prijs: l.salesPrice,
          }));

          regels.push({ omschrijving: titel, regelsoort, bedrag, begroting });
        }

        groepen.push({ pad, regels });
      }
    }
  }

  const opslagen = berekenOpslagen(
    salesTotal,
    project.indirecteKostenPercent ?? 0,
    project.winstPercent ?? 0,
    project.risicoPercent ?? 0,
    project.onvoorzienPercent ?? 0
  );
  const opslagRegels: [string, number][] = [
    ["Algemene kosten", opslagen.algemeneKosten],
    ["Winst", opslagen.winst],
    ["Risico", opslagen.risico],
    ["Onvoorzien", opslagen.onvoorzien],
  ];
  const opslagRegelsGefilterd = opslagRegels.filter(([, bedrag]) => bedrag !== 0);
  if (opslagRegelsGefilterd.length > 0) {
    groepen.push({
      pad: "Overig",
      regels: opslagRegelsGefilterd.map(([omschrijving, bedrag]) => ({
        omschrijving,
        regelsoort: "opslag" as Regelsoort,
        bedrag,
        begroting: [],
      })),
    });
  }

  return groepen;
}

async function main() {
  const calculatieVbg = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    db: { schema: "calculatie_vbg" },
  });
  const werkbon = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    db: { schema: "werkbon" },
  });

  const { data: rijen, error } = await calculatieVbg
    .from("projects")
    .select("id, data")
    .eq("data->>status", "gewonnen");

  if (error || !rijen) {
    throw new Error(`Kan gewonnen projecten niet ophalen: ${error?.message}`);
  }

  console.log(`${rijen.length} gewonnen project(en) gevonden in Calculatie VBG.\n`);

  for (const rij of rijen) {
    const project = rij.data as CalcProject;
    const groepen = bouwGroepen(project);

    const input: ImportInput = {
      project: {
        naam: project.name,
        status: "actief",
        adres: project.address || null,
        klantnaam: project.client || null,
        calculatie_ref: project.id,
      },
      groepen,
    };

    console.log(`=== ${project.name} (calculatie-id ${project.id}) ===`);
    try {
      const rapport = await importeerOfferteProject(werkbon, input);
      console.log(`  project_id:        ${rapport.project_id}`);
      console.log(`  groepen:           ${rapport.aantal_groepen}`);
      console.log(`  offerteregels:     ${rapport.aantal_offerte_regels}`);
      console.log(`  begrotingsregels:  ${rapport.aantal_begroting_regels}`);
      if (rapport.afwijkingen.length === 0) {
        console.log("  geen afwijkingen");
      } else {
        for (const a of rapport.afwijkingen) console.log(`  AFWIJKING: ${a}`);
      }
    } catch (err) {
      console.error(`  MISLUKT: ${err instanceof Error ? err.message : String(err)}`);
    }
    console.log("");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
