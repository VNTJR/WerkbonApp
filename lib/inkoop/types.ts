export type Documentsoort = "bon" | "factuur" | "pakbon" | "po" | "retour";
export type Koppelsoort = "regels" | "groep" | "buiten_offerte" | "melding";
export type InkoopStatus = "geregistreerd" | "factuur_gematcht" | "goedgekeurd" | "betaald";

export interface LeverancierRow {
  id: string;
  naam: string;
}

export interface OfferteRegelOptie {
  id: string;
  omschrijving: string;
  groepLabel: string;
}

export interface MeldingOptie {
  id: string;
  omschrijving: string | null;
  soort: string;
}

export interface InkoopRow {
  id: string;
  documentsoort: Documentsoort;
  leverancier_id: string | null;
  leverancier_naam: string | null;
  nummer: string | null;
  bedrag_excl: number | null;
  koppelsoort: Koppelsoort;
  status: InkoopStatus;
  created_at: string;
  aantal_gekoppelde_regels: number;
}

export interface InkoopData {
  project: { id: string; naam: string };
  leveranciers: LeverancierRow[];
  groepen: { id: string; label: string }[];
  regels: OfferteRegelOptie[];
  meldingen: MeldingOptie[];
  inkoopLijst: InkoopRow[];
}
