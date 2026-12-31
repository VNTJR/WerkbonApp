import { dagenTussen } from "@/lib/datum";
import { SIGNAAL_GRENZEN } from "@/lib/berekeningen/config";
import type { RegelInvoer } from "@/lib/berekeningen/voortgang";
import type { GeaggregeerdResultaat } from "@/lib/berekeningen/voortgang";
import type { ProjectStatus, Signaal } from "./types";

export interface SignalenInvoer {
  projectId: string;
  projectNaam: string;
  status: ProjectStatus;
  /** Project-brede aggregatie (zie lib/berekeningen/voortgang.ts). */
  resultaat: GeaggregeerdResultaat;
  /** Eén regel per offertepost (arbeid), voor de post-niveau-signalen. */
  regels: RegelInvoer[];
  /** gemeld_op (ISO) van elke melding die nog op status "gemeld" staat. */
  gemeldeMeldingenData: string[];
  inkoopOnvolledigAantal: number;
  /** Aantal werkbonnen met aanwezigen maar 0 geboekte uren. */
  werkbonnenZonderUrenAantal: number;
  /** null = nog nooit een werkbon gehad. */
  laatsteWerkbonDatum: string | null;
  /** 'YYYY-MM-DD', los doorgegeven voor testbaarheid (geen Date.now() in de module). */
  vandaag: string;
}

export function berekenSignalenVoorProject(invoer: SignalenInvoer): Signaal[] {
  const { projectId, projectNaam, resultaat, vandaag } = invoer;
  const projectLink = `/project/${projectId}/dashboard`;
  const signalen: Signaal[] = [];

  if (resultaat.begrootUren > 0 && resultaat.werkelijkeUren > resultaat.begrootUren) {
    signalen.push({ type: "over_begroting", projectId, projectNaam, link: projectLink });
  }

  if (
    resultaat.begrootUren > 0 &&
    resultaat.prognoseUren > resultaat.begrootUren * (1 + SIGNAAL_GRENZEN.prognoseOverschrijdingPercentage / 100)
  ) {
    signalen.push({ type: "dreigt_over_te_lopen", projectId, projectNaam, link: projectLink });
  }

  const urenZonderVoortgangAantal = invoer.regels.filter(
    (r) =>
      r.begrootUren > 0 &&
      r.werkelijkeUren / r.begrootUren >= SIGNAAL_GRENZEN.urenZonderVoortgangDrempelPercentage / 100 &&
      r.voortgangPercentage === 0
  ).length;
  if (urenZonderVoortgangAantal > 0) {
    signalen.push({ type: "uren_zonder_voortgang", projectId, projectNaam, aantal: urenZonderVoortgangAantal, link: projectLink });
  }

  const voortgangZonderUrenAantal = invoer.regels.filter(
    (r) => r.begrootUren > 0 && r.voortgangPercentage === 100 && r.werkelijkeUren === 0
  ).length;
  if (voortgangZonderUrenAantal > 0) {
    signalen.push({ type: "voortgang_zonder_uren", projectId, projectNaam, aantal: voortgangZonderUrenAantal, link: projectLink });
  }

  if (invoer.werkbonnenZonderUrenAantal > 0) {
    signalen.push({ type: "werkbon_zonder_uren", projectId, projectNaam, aantal: invoer.werkbonnenZonderUrenAantal, link: projectLink });
  }

  const begrotingOntbreektAantal = invoer.regels.filter((r) => r.begrootUren === 0 && (r.voortgangPercentage > 0 || r.werkelijkeUren > 0)).length;
  if (begrotingOntbreektAantal > 0) {
    signalen.push({ type: "begroting_ontbreekt", projectId, projectNaam, aantal: begrotingOntbreektAantal, link: projectLink });
  }

  const meerwerkOpenAantal = invoer.gemeldeMeldingenData.filter(
    (gemeldOp) => dagenTussen(gemeldOp.slice(0, 10), vandaag) > SIGNAAL_GRENZEN.meerwerkOpenDagen
  ).length;
  if (meerwerkOpenAantal > 0) {
    signalen.push({ type: "meerwerk_open", projectId, projectNaam, aantal: meerwerkOpenAantal, link: "/kantoor" });
  }

  if (invoer.inkoopOnvolledigAantal > 0) {
    signalen.push({ type: "inkoop_onvolledig", projectId, projectNaam, aantal: invoer.inkoopOnvolledigAantal, link: "/kantoor" });
  }

  const isLopend = invoer.status === "gepland" || invoer.status === "actief";
  if (isLopend) {
    const stil = invoer.laatsteWerkbonDatum == null || dagenTussen(invoer.laatsteWerkbonDatum, vandaag) > SIGNAAL_GRENZEN.stilProjectDagen;
    if (stil) signalen.push({ type: "stil_project", projectId, projectNaam, link: projectLink });
  }

  return signalen;
}
