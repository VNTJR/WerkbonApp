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
