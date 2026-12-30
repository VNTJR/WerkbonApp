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
  gemiddeldePercentage: number | null;
  begrootUren: number;
  werkelijkeUren: number;
}

export interface DashboardData {
  project: { id: string; naam: string };
  groepen: DashboardGroep[];
  totaalBegrootUren: number;
  totaalWerkelijkeUren: number;
  totaalPercentage: number | null;
  regieUrenMeerwerk: number;
}
