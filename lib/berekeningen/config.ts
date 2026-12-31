/**
 * Eén plek voor de grenswaarden van het totaaldashboard en de signalen,
 * zodat ze niet verspreid in losse componenten staan.
 */
export const SIGNAAL_GRENZEN = {
  /** "Dreigt over te lopen": prognose meer dan dit percentage boven begroot. */
  prognoseOverschrijdingPercentage: 10,
  /** "Uren zonder voortgang": dit percentage van de begrote uren gebruikt, voortgang nog 0%. */
  urenZonderVoortgangDrempelPercentage: 50,
  /** "Meerwerk open": langer dan dit aantal dagen op status "gemeld". */
  meerwerkOpenDagen: 3,
  /** "Stil project": lopend project zonder werkbon in dit aantal dagen. */
  stilProjectDagen: 7,
  /** Hooveel signalen het totaaldashboard standaard toont ("Toon alles" voor de rest). */
  maxSignalenOpDashboard: 8,
} as const;

/**
 * Meldingen (meerwerk/minderwerk/blokkade) in een van deze statussen tellen
 * mee als "open" -- nog ergens op wachtend. Afgehandeld/vervallen niet.
 */
export const MELDING_OPEN_STATUSSEN = [
  "gemeld",
  "wacht_op_prijs",
  "offerte_verstuurd",
  "akkoord_klant",
  "in_begroting",
  "akkoord_ter_plekke",
  "open",
] as const;
