export type MeldingSoort = "meerwerk" | "minderwerk" | "blokkade";
export type OpdrachtDoor = "klant" | "niels" | "uitvoerder";
export type Afrekening = "vaste_prijs" | "regie";
export type Oorzaak = "leverancier" | "onderaannemer" | "klant" | "anders";
export type MeldingStatus =
  | "gemeld"
  | "wacht_op_prijs"
  | "offerte_verstuurd"
  | "akkoord_klant"
  | "in_begroting"
  | "gefactureerd"
  | "akkoord_ter_plekke"
  | "vervallen"
  | "open"
  | "opgelost";

export interface MeldingRow {
  id: string;
  soort: MeldingSoort;
  offerte_groep_id: string | null;
  omschrijving: string | null;
  hoeveelheid: number | null;
  eenheid: string | null;
  opdracht_door: OpdrachtDoor | null;
  klant_geinformeerd: boolean;
  directe_uitvoering: boolean;
  afrekening: Afrekening | null;
  handtekening_pad: string | null;
  oorzaak: Oorzaak | null;
  status: MeldingStatus;
  gemeld_op: string;
}

export interface MeldingenData {
  project: { id: string; naam: string };
  groepen: { id: string; label: string }[];
  medewerkers: { id: string; naam: string }[];
  meldingen: MeldingRow[];
}
