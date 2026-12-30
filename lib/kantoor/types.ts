export type InboxSoort = "werkbon" | "meerwerk" | "minderwerk" | "blokkade" | "inkoop";

export interface InboxVeld {
  label: string;
  waarde: string;
}

export interface InboxFoto {
  id: string;
  opslagpad: string;
}

export interface InboxItem {
  id: string;
  soort: InboxSoort;
  titel: string;
  projectId: string;
  projectNaam: string;
  door: string;
  wanneer: string;
  status: string;
  velden: InboxVeld[];
  fotos: InboxFoto[];
  /** Voor statushistorie: welke tabel/entiteit dit is in de historie. */
  entiteit: "melding" | "inkoop" | "werkbon";
}

export interface InboxData {
  projecten: { id: string; naam: string }[];
  items: InboxItem[];
}

export interface StatusHistorieRow {
  van: string | null;
  naar: string;
  door_naam: string | null;
  op: string;
}
