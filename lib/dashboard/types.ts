import type { GeaggregeerdResultaat } from "@/lib/berekeningen/voortgang";

export interface DashboardRegel {
  id: string;
  omschrijving: string;
  arbeid: boolean;
  percentage: number | null; // laatste gemelde stand (alleen zinvol voor arbeidsregels)
  begrootUren: number;
  werkelijkeUren: number;
}

export interface DashboardGroep {
  id: string;
  label: string;
  regels: DashboardRegel[];
  resultaat: GeaggregeerdResultaat;
}

export interface DashboardData {
  project: { id: string; naam: string };
  groepen: DashboardGroep[];
  resultaat: GeaggregeerdResultaat;
  regieUrenMeerwerk: number;
  openMeerwerkAantal: number;
  totaalInkoop: number;
  /** true als er een werkbon is met aanwezigen maar zonder geboekte uren -- vermoedelijk vergeten. */
  urenOntbrekenWaarschuwing: boolean;
}
