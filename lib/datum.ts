/** Datum van vandaag in Europe/Amsterdam-tijd als 'YYYY-MM-DD', ongeacht de tijdzone van server of browser. */
export function vandaagNL(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam" }).format(new Date());
}

const DAGEN = ["zo", "ma", "di", "wo", "do", "vr", "za"];
const MAANDEN = [
  "jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec",
];

/** bv. "MA 23 DEC" uit "2026-12-23". */
export function datumLabel(datum: string): string {
  const d = new Date(datum + "T12:00:00"); // middag om tijdzone-afrondingsfouten te vermijden
  return `${DAGEN[d.getDay()]} ${d.getDate()} ${MAANDEN[d.getMonth()]}`.toUpperCase();
}

/** 'YYYY-MM-DD' van `n` dagen vóór vandaag (Europe/Amsterdam). */
export function datumNDagenTerug(n: number): string {
  const d = new Date(vandaagNL() + "T12:00:00");
  d.setDate(d.getDate() - n);
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam" }).format(d);
}

/** Aantal hele dagen tussen twee 'YYYY-MM-DD'-datums (b - a), negatief als b vóór a ligt. */
export function dagenTussen(a: string, b: string): number {
  const msPerDag = 24 * 60 * 60 * 1000;
  return Math.round((new Date(b + "T12:00:00").getTime() - new Date(a + "T12:00:00").getTime()) / msPerDag);
}

/**
 * Maandag t/m zondag van de week die `weekOffset` weken van deze week af ligt
 * (0 = huidige week, -1 = vorige week, 1 = volgende week), in
 * Europe/Amsterdam-tijd.
 */
export function weekGrenzen(weekOffset: number): { van: string; totEnMet: string; label: string } {
  const vandaag = new Date(vandaagNL() + "T12:00:00");
  const isoDagNummer = (vandaag.getDay() + 6) % 7; // maandag = 0 .. zondag = 6
  const maandagDezeWeek = new Date(vandaag);
  maandagDezeWeek.setDate(vandaag.getDate() - isoDagNummer + weekOffset * 7);

  const zondag = new Date(maandagDezeWeek);
  zondag.setDate(maandagDezeWeek.getDate() + 6);

  const fmt = (d: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam" }).format(d);
  const van = fmt(maandagDezeWeek);
  const totEnMet = fmt(zondag);

  return { van, totEnMet, label: `${datumLabel(van)} – ${datumLabel(totEnMet)}` };
}
