import type { NaslagEenheid, SoortWerk } from "./types";

/**
 * Trefwoorden per soort werk, van specifiek naar algemeen -- de eerste match
 * wint (bv. "vloerverwarming" vóór het algemenere "leiding"/"water").
 * Puur een voorstel: kantoor bevestigt of past aan voor het wordt opgeslagen.
 */
const TREFWOORDEN: [string, RegExp][] = [
  ["Vloerverwarming", /vloerverwarming/i],
  ["Sloop", /sloop|demontage|verwijderen|afbreken/i],
  ["Grondwerk", /grondwerk|uitgraven|graafwerk|grond afvoer/i],
  ["Fundering", /funderin|bekisting|wapening|beton storten/i],
  ["HSB", /hsb|houtskeletbouw/i],
  ["Constructie", /constructie|draagbalk|kolom|staalconstructie/i],
  ["Kozijnen", /kozijn|glas|raam(?!werk)/i],
  ["Dak", /dak(?!pen)|dakkapel|dakbedekking|dakisolatie/i],
  ["Gevel", /gevel|keralit/i],
  ["Plafond en wanden", /plafond|systeemwand|scheidingswand/i],
  ["Stucwerk", /stuc|stukadoor/i],
  ["Tegelwerk", /tegel/i],
  ["Elektra", /elektra|stopcontact|schakelmateriaal|bekabeling|groepenkast|lichtpunt|inbouwspot/i],
  ["Sanitair", /sanitair|toilet|wastafel|douche|ligbad/i],
  ["Water en riool", /riool|hwa|waterleiding|afvoerleiding/i],
  ["Afbouw", /afbouw|afwerking/i],
];

export function stelSoortWerkVoor(omschrijving: string, soortenWerk: SoortWerk[]): SoortWerk | null {
  for (const [naam, patroon] of TREFWOORDEN) {
    if (patroon.test(omschrijving)) {
      const match = soortenWerk.find((s) => s.naam === naam);
      if (match) return match;
    }
  }
  return null;
}

/** Zet de vrije eenheid uit de calculatie (bv. "m2", "st", "u") om naar één van de drie naslag-eenheden, als dat eenduidig kan. */
export function stelEenheidVoor(eenheid: string | null): NaslagEenheid | null {
  if (!eenheid) return null;
  const e = eenheid.trim().toLowerCase();
  if (e === "m²" || e === "m2") return "m²";
  if (e === "m¹" || e === "m1" || e === "m") return "m¹";
  if (e === "st" || e === "stuk" || e === "stuks" || e === "stk") return "stuk";
  return null;
}
