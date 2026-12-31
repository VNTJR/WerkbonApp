export type ProjectStatus = "gepland" | "actief" | "opgeleverd" | "gearchiveerd";

export interface ProjectenLijstRij {
  id: string;
  naam: string;
  adres: string | null;
  status: ProjectStatus;
  voortgangPercentage: number | null;
  openMeerwerkAantal: number;
  laatsteWerkbonDatum: string | null;
}
