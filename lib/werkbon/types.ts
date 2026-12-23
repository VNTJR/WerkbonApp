export type Regelsoort = "normaal" | "verrekenpost" | "stelpost" | "opslag";
export type Dagdeel = "heel" | "half";

export interface OfferteRegelRow {
  id: string;
  omschrijving: string;
  regelsoort: Regelsoort;
  begroot_aantal: number | null;
  eenheid: string | null;
  volgorde: number;
  /** Puur opgebouwd uit arbeids-calculatieregels -- bepaalt of de Voortgang- en Uren-blokken deze regel tonen. */
  arbeid: boolean;
}

export interface OfferteGroepRow {
  id: string;
  pad: string;
  ruimte: string;
  fase: string | null;
  deelproject: string | null;
  volgorde: number;
  regels: OfferteRegelRow[];
}

export interface MedewerkerRow {
  id: string;
  naam: string;
}

export interface VoortgangStand {
  offerte_regel_id: string;
  percentage: number | null;
  werkelijk_aantal: number | null;
}

export interface FotoRow {
  id: string;
  opslagpad: string;
}

/** Daadwerkelijk gewerkte uren van één persoon op één offerteregel, op de dag van deze werkbon. */
export interface UrenStand {
  medewerker_id: string;
  offerte_regel_id: string;
  uren: number;
}

export interface WerkbonData {
  project: { id: string; naam: string; adres: string | null };
  groepen: OfferteGroepRow[];
  medewerkers: MedewerkerRow[];
  datum: string;
  bestaandeWerkbon: {
    id: string;
    opmerking: string | null;
    aanwezigheid: { medewerker_id: string; dagdeel: Dagdeel }[];
    fotos: FotoRow[];
  } | null;
  standen: VoortgangStand[];
  uren: UrenStand[];
}
