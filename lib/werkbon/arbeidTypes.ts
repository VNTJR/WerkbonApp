// Calculatie-regeltypes die als "arbeid" tellen in werkbon (bevestigd door
// Niels, zie docs/PLAN-teamleader-n8n.md punt 4): Medewerker, Onderaannemer,
// Verrekenpost (nieuw type in Calculatie VBG) en Verzamelpost (nieuw type --
// arbeid+materiaal in één prijs, bv. vloerverwarming, meterkasten). Inhuur en
// Ondernemersloon zijn op verzoek uit de keuzelijst in Calculatie VBG gehaald
// en tellen hier dus ook niet meer mee; "arbeid (oud)" (legacy "labor")
// blijft uit voorzorg wel meetellen voor eventuele oude calculatieregels.
// Gedeeld tussen de import (arbeid-vlag per offerteregel bepalen) en het
// project-dashboard (begrote uren optellen uit begroting_regels).
export const ARBEID_TYPES = new Set(["medewerker", "onderaannemer", "verrekenpost", "verzamelpost", "arbeid (oud)"]);

export function isArbeidType(type: string | null | undefined): boolean {
  return type != null && ARBEID_TYPES.has(type.toLowerCase());
}
