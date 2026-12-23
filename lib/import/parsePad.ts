/**
 * Groepskoppen in Teamleader zijn het pad uit de calculatie, maar niet altijd
 * op hetzelfde niveau: "Ruimte - Fase" of "Ruimte - Fase - Deelproject".
 * Gesplitst op " - " (spatie-streepje-spatie), zodat een koppelteken binnen
 * een naam zelf niet per ongeluk als scheidingsteken wordt gezien.
 */
export function parsePad(pad: string): { ruimte: string; fase: string | null; deelproject: string | null } {
  const delen = pad.split(" - ").map((d) => d.trim());
  return {
    ruimte: delen[0] ?? pad,
    fase: delen[1] ?? null,
    deelproject: delen[2] ?? null,
  };
}
