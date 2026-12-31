import type { NaslagSoortOverzicht } from "./types";

/** Komma als decimaalteken, voor puntkomma-gescheiden CSV (NL-Excel). */
function getal(n: number): string {
  return n.toLocaleString("nl-NL", { maximumFractionDigits: 2 });
}

function veld(tekst: string): string {
  return `"${tekst.replace(/"/g, '""')}"`;
}

const KOPREGEL = [
  "Soort werk",
  "Aantal posten",
  "Aantal projecten",
  "Begrote uren",
  "Werkelijke uren",
  "Afwijking %",
  "Eenheid",
  "Uren per eenheid",
  "Posten per eenheid",
].join(";");

export function bouwNaslagCsv(overzicht: NaslagSoortOverzicht[]): string {
  const regels = [KOPREGEL];

  for (const o of overzicht) {
    const basis = [
      veld(o.soortWerkNaam),
      o.aantalPosten,
      o.aantalProjecten,
      getal(o.begrootUren),
      getal(o.werkelijkeUren),
      o.afwijkingPercentage != null ? getal(o.afwijkingPercentage) : "",
    ];

    if (o.perEenheid.length === 0) {
      regels.push([...basis, "", "", ""].join(";"));
    } else {
      for (const e of o.perEenheid) {
        regels.push([...basis, veld(e.eenheid), getal(e.urenPerEenheid), e.aantalPosten].join(";"));
      }
    }
  }

  return regels.join("\r\n");
}
