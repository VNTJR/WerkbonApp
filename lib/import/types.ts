export type Regelsoort = "normaal" | "verrekenpost" | "stelpost" | "opslag";

/** Eén bevroren begroting-regel (calculatieregel) onder een offerteregel. */
export interface BegrotingRegelInput {
  ruimte?: string | null;
  fase?: string | null;
  deelproject?: string | null;
  type?: string | null;
  omschrijving?: string | null;
  aantal?: number | null;
  eenheid?: string | null;
  ink_prijs?: number | null;
  verk_prijs?: number | null;
  /** Alleen gevuld door de CSV-testadapter, ter traceerbaarheid. */
  csv_regel?: number | null;
}

export interface OfferteRegelInput {
  omschrijving: string;
  regelsoort: Regelsoort;
  /** Verkoopbedrag van de regel (= verkoopbedrag in de database). */
  bedrag: number;
  begroot_aantal?: number | null;
  eenheid?: string | null;
  eenheidsprijs?: number | null;
  teamleader_line_ref?: string | null;
  begroting: BegrotingRegelInput[];
}

export interface OfferteGroepInput {
  /** Volledig pad, bv. "Algemeen - Installatie en elektra - Vloerverwarming". */
  pad: string;
  regels: OfferteRegelInput[];
}

export interface ImportInput {
  project: {
    naam: string;
    /** Standaard "actief" -- een gewonnen deal/geaccepteerde offerte betekent dat het project start. */
    status?: "gepland" | "actief" | "opgeleverd";
    adres?: string | null;
    klantnaam?: string | null;
    teamleader_deal_id?: string | null;
    teamleader_quotation_id?: string | null;
    calculatie_ref?: string | null;
    aanbetaling_bedrag?: number | null;
    /** Voor de §7-controle: het totaal zoals de offerte het zelf claimt. */
    totaal_excl_btw?: number | null;
  };
  groepen: OfferteGroepInput[];
}

export interface ImportRapport {
  project_id: string;
  aantal_groepen: number;
  aantal_offerte_regels: number;
  aantal_begroting_regels: number;
  afwijkingen: string[];
}
