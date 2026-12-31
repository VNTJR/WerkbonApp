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
  /** Overschrijft het getoonde statuslabel zonder de echte status (en daarmee de workflow-knoppen) te wijzigen -- bv. "Aanvullen" bij ontbrekende inkoopgegevens. */
  labelOverride?: string;
  /** Alleen bij soort "inkoop" met labelOverride "Aanvullen": huidige waarden voor het invulformulier. */
  inkoopAanvullen?: { leverancierId: string | null; bedragExcl: number | null };
  velden: InboxVeld[];
  fotos: InboxFoto[];
  /** Voor statushistorie: welke tabel/entiteit dit is in de historie. */
  entiteit: "melding" | "inkoop" | "werkbon";
}

export interface InboxData {
  projecten: { id: string; naam: string }[];
  leveranciers: { id: string; naam: string }[];
  items: InboxItem[];
}

export interface StatusHistorieRow {
  van: string | null;
  naar: string;
  door_naam: string | null;
  op: string;
}

/** Eindstatus per soort -- alles daarvoor telt als "onafgehandeld" (zie telOnafgehandeld). */
export const EINDSTATUS: Record<InboxSoort, string> = {
  meerwerk: "gefactureerd",
  minderwerk: "gefactureerd",
  blokkade: "opgelost",
  inkoop: "betaald",
  werkbon: "verwerkt",
};

export function telOnafgehandeld(items: InboxItem[]): number {
  return items.filter((i) => i.status !== EINDSTATUS[i.soort]).length;
}
