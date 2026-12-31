import type { NaslagEenheid, NaslagEenheidStat, NaslagRegel, NaslagSoortOverzicht } from "./types";

const MIN_PROJECTEN = 3;

export interface RuweNaslagRegel {
  offerteRegelId: string;
  omschrijving: string;
  projectId: string;
  projectNaam: string;
  soortWerkId: string;
  soortWerkNaam: string;
  begrootUren: number;
  werkelijkeUren: number;
  percentage: number | null;
  hoeveelheid: number | null;
  eenheid: NaslagEenheid | null;
  uitgesloten: boolean;
  uitsluitReden: string | null;
}

/** Posten op 100%, met geboekte uren, met een begroting > 0, niet uitgesloten. */
function telMee(r: RuweNaslagRegel): boolean {
  return !r.uitgesloten && r.percentage === 100 && r.werkelijkeUren > 0 && r.begrootUren > 0;
}

export function berekenNaslagOverzicht(alleRegels: RuweNaslagRegel[]): NaslagSoortOverzicht[] {
  const perSoort = new Map<string, RuweNaslagRegel[]>();
  for (const r of alleRegels) {
    if (!perSoort.has(r.soortWerkId)) perSoort.set(r.soortWerkId, []);
    perSoort.get(r.soortWerkId)!.push(r);
  }

  const resultaat: NaslagSoortOverzicht[] = [];

  for (const [soortWerkId, regels] of perSoort) {
    const meetellend = regels.filter(telMee);
    const aantalProjecten = new Set(meetellend.map((r) => r.projectId)).size;
    const teWeinigGegevens = aantalProjecten < MIN_PROJECTEN;

    const begrootUren = meetellend.reduce((s, r) => s + r.begrootUren, 0);
    const werkelijkeUren = meetellend.reduce((s, r) => s + r.werkelijkeUren, 0);
    const afwijkingPercentage = teWeinigGegevens || begrootUren === 0 ? null : ((werkelijkeUren - begrootUren) / begrootUren) * 100;

    const perEenheidMap = new Map<NaslagEenheid, { uren: number; hoeveelheid: number; aantal: number }>();
    for (const r of meetellend) {
      if (!r.eenheid || r.hoeveelheid == null || r.hoeveelheid <= 0) continue;
      const stand = perEenheidMap.get(r.eenheid) ?? { uren: 0, hoeveelheid: 0, aantal: 0 };
      stand.uren += r.werkelijkeUren;
      stand.hoeveelheid += r.hoeveelheid;
      stand.aantal += 1;
      perEenheidMap.set(r.eenheid, stand);
    }
    const perEenheid: NaslagEenheidStat[] = Array.from(perEenheidMap.entries()).map(([eenheid, s]) => ({
      eenheid,
      aantalPosten: s.aantal,
      urenPerEenheid: s.uren / s.hoeveelheid,
    }));

    const naslagRegels: NaslagRegel[] = regels.map((r) => ({
      offerteRegelId: r.offerteRegelId,
      omschrijving: r.omschrijving,
      projectNaam: r.projectNaam,
      begrootUren: r.begrootUren,
      werkelijkeUren: r.werkelijkeUren,
      percentage: r.percentage,
      hoeveelheid: r.hoeveelheid,
      eenheid: r.eenheid,
      telMee: telMee(r),
      uitgesloten: r.uitgesloten,
      uitsluitReden: r.uitsluitReden,
    }));

    resultaat.push({
      soortWerkId,
      soortWerkNaam: regels[0].soortWerkNaam,
      aantalPosten: meetellend.length,
      aantalProjecten,
      begrootUren,
      werkelijkeUren,
      afwijkingPercentage,
      perEenheid,
      teWeinigGegevens,
      regels: naslagRegels,
    });
  }

  return resultaat.sort((a, b) => a.soortWerkNaam.localeCompare(b.soortWerkNaam));
}
