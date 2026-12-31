export type NaslagEenheid = "m²" | "m¹" | "stuk";

export interface SoortWerk {
  id: string;
  naam: string;
}

export interface OnbekoppeldePost {
  id: string;
  omschrijving: string;
  begrootAantal: number | null;
  eenheid: string | null;
  projectNaam: string;
  groepLabel: string;
}

export interface NaslagRegel {
  offerteRegelId: string;
  omschrijving: string;
  projectNaam: string;
  begrootUren: number;
  werkelijkeUren: number;
  percentage: number | null;
  hoeveelheid: number | null;
  eenheid: NaslagEenheid | null;
  /** Telt niet mee in de berekening -- 100%, uren geboekt, begroot > 0. */
  telMee: boolean;
  uitgesloten: boolean;
  uitsluitReden: string | null;
}

export interface NaslagEenheidStat {
  eenheid: NaslagEenheid;
  aantalPosten: number;
  urenPerEenheid: number;
}

export interface NaslagSoortOverzicht {
  soortWerkId: string;
  soortWerkNaam: string;
  aantalPosten: number;
  aantalProjecten: number;
  begrootUren: number;
  werkelijkeUren: number;
  /** null = te weinig gegevens (minder dan 3 projecten). */
  afwijkingPercentage: number | null;
  perEenheid: NaslagEenheidStat[];
  teWeinigGegevens: boolean;
  regels: NaslagRegel[];
}
