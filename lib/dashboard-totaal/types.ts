import type { GeaggregeerdResultaat } from "@/lib/berekeningen/voortgang";

export type ProjectStatus = "gepland" | "actief" | "opgeleverd" | "gearchiveerd";

export type SignaalType =
  | "over_begroting"
  | "dreigt_over_te_lopen"
  | "uren_zonder_voortgang"
  | "voortgang_zonder_uren"
  | "werkbon_zonder_uren"
  | "begroting_ontbreekt"
  | "meerwerk_open"
  | "inkoop_onvolledig"
  | "stil_project";

export interface Signaal {
  type: SignaalType;
  projectId: string;
  projectNaam: string;
  /** Hoeveel posten/rijen dit signaal raakt (voor "X posten zonder begroting" e.d.). undefined = enkelvoudig (bv. stil project). */
  aantal?: number;
  link: string;
}

export const SIGNAAL_LABELS: Record<SignaalType, string> = {
  over_begroting: "Over begroting",
  dreigt_over_te_lopen: "Dreigt over te lopen",
  uren_zonder_voortgang: "Uren zonder voortgang",
  voortgang_zonder_uren: "Voortgang zonder uren",
  werkbon_zonder_uren: "Werkbon zonder uren",
  begroting_ontbreekt: "Begroting ontbreekt",
  meerwerk_open: "Meerwerk open",
  inkoop_onvolledig: "Inkoop onvolledig",
  stil_project: "Stil project",
};

/** Prioriteit voor de "hooguit 8, belangrijkste eerst"-sortering -- lager = belangrijker. */
export const SIGNAAL_PRIORITEIT: Record<SignaalType, number> = {
  over_begroting: 0,
  dreigt_over_te_lopen: 1,
  stil_project: 2,
  werkbon_zonder_uren: 3,
  uren_zonder_voortgang: 4,
  voortgang_zonder_uren: 5,
  begroting_ontbreekt: 6,
  meerwerk_open: 7,
  inkoop_onvolledig: 8,
};

export interface ProjectRegel {
  id: string;
  naam: string;
  status: ProjectStatus;
  resultaat: GeaggregeerdResultaat;
  openMeerwerkAantal: number;
  inkoopTotaal: number;
  laatsteWerkbonDatum: string | null;
}

export interface MedewerkerWeekRegel {
  medewerkerId: string;
  naam: string;
  uren: number;
}

export interface ProjectWeekRegel {
  projectId: string;
  projectNaam: string;
  uren: number;
}

export interface TotaalDashboardData {
  cijfers: {
    lopendeProjecten: number;
    urenDezeWeek: number;
    openMeerwerkmeldingen: number;
    inkoopDezeMaandExclBtw: number;
  };
  alleSignalen: Signaal[];
  projecten: ProjectRegel[];
  week: {
    offset: number;
    label: string;
    perMedewerker: MedewerkerWeekRegel[];
    perProject: ProjectWeekRegel[];
    totaalUren: number;
  };
}
