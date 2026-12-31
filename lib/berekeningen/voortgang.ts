/**
 * Eén centrale module voor voortgang-/urenberekeningen, gebruikt door zowel
 * het projectdashboard als het totaaldashboard. Puur functies, geen
 * database-toegang -- zie voortgang.test.ts voor het rekenvoorbeeld uit de
 * opdracht.
 *
 * Regie-uren op meerwerk horen hier nadrukkelijk niet bij: die lopen via een
 * aparte teller en tellen niet mee in begroot/werkelijk/prognose van de
 * offerteposten (zie laadDashboardData.ts: regieUrenMeerwerk).
 */

export interface RegelInvoer {
  /** Begrote uren voor deze post (0 als onbekend/niet van toepassing). */
  begrootUren: number;
  /** 0-100. 0 als er nog geen voortgang gemeld is. */
  voortgangPercentage: number;
  /** Som van de geboekte uren op deze post. */
  werkelijkeUren: number;
}

export interface RegelResultaat {
  verdiendeUren: number;
  verschilTotNu: number;
  prognoseUren: number;
}

export interface GeaggregeerdResultaat {
  begrootUren: number;
  werkelijkeUren: number;
  verdiendeUren: number;
  /** null als er geen enkele post is. */
  voortgangPercentage: number | null;
  /** false = alle begrote uren waren 0, teruggevallen op het ongewogen gemiddelde. */
  gewogen: boolean;
  verschilTotNu: number;
  prognoseUren: number;
  /** Posten met begrootUren = 0 -- tellen niet mee in de gewogen voortgang, wel in begrootUren/werkelijkeUren/prognose. */
  aantalZonderBegroting: number;
  aantalPosten: number;
}

const PROGNOSE_DREMPEL_PERCENTAGE = 25;

export function berekenRegel(regel: RegelInvoer): RegelResultaat {
  const { begrootUren, voortgangPercentage, werkelijkeUren } = regel;
  const fractie = voortgangPercentage / 100;

  const verdiendeUren = begrootUren * fractie;
  const verschilTotNu = verdiendeUren - werkelijkeUren;

  const prognoseUren =
    voortgangPercentage >= PROGNOSE_DREMPEL_PERCENTAGE && werkelijkeUren > 0
      ? werkelijkeUren / fractie
      : Math.max(begrootUren, werkelijkeUren);

  return { verdiendeUren, verschilTotNu, prognoseUren };
}

export function aggregeer(regels: RegelInvoer[]): GeaggregeerdResultaat {
  if (regels.length === 0) {
    return {
      begrootUren: 0,
      werkelijkeUren: 0,
      verdiendeUren: 0,
      voortgangPercentage: null,
      gewogen: true,
      verschilTotNu: 0,
      prognoseUren: 0,
      aantalZonderBegroting: 0,
      aantalPosten: 0,
    };
  }

  const perRegel = regels.map(berekenRegel);

  const begrootUren = regels.reduce((s, r) => s + r.begrootUren, 0);
  const werkelijkeUren = regels.reduce((s, r) => s + r.werkelijkeUren, 0);
  const verdiendeUren = perRegel.reduce((s, r) => s + r.verdiendeUren, 0);
  const prognoseUren = perRegel.reduce((s, r) => s + r.prognoseUren, 0);
  const verschilTotNu = verdiendeUren - werkelijkeUren;
  const aantalZonderBegroting = regels.filter((r) => r.begrootUren === 0).length;

  let voortgangPercentage: number;
  let gewogen: boolean;
  if (begrootUren > 0) {
    voortgangPercentage = (verdiendeUren / begrootUren) * 100;
    gewogen = true;
  } else {
    // Alle begrote uren zijn 0 -- gewogen gemiddelde is niet zinvol (0/0),
    // terugvallen op het gewone gemiddelde van de gemelde percentages.
    voortgangPercentage = regels.reduce((s, r) => s + r.voortgangPercentage, 0) / regels.length;
    gewogen = false;
  }

  return {
    begrootUren,
    werkelijkeUren,
    verdiendeUren,
    voortgangPercentage,
    gewogen,
    verschilTotNu,
    prognoseUren,
    aantalZonderBegroting,
    aantalPosten: regels.length,
  };
}
