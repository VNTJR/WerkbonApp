import type { GeaggregeerdResultaat } from "@/lib/berekeningen/voortgang";
import { SIGNAAL_GRENZEN } from "@/lib/berekeningen/config";

export type StatusKleur = "ok" | "opletten" | "over";

/**
 * Eén plek voor de drie statuskleuren (zie fase 3: "groen = op schema,
 * oranje = opletten, rood = over begroting"). Gebruik deze klassen altijd
 * sámen met tekst of een icoon -- kleur alleen is niet toegestaan. Het
 * roestbruin (accent) wordt hier nooit gebruikt: dat is de actiekleur, geen
 * waarschuwingskleur.
 */
export const STATUS_TEKST: Record<StatusKleur, string> = {
  ok: "text-green-700",
  opletten: "text-amber-700",
  over: "text-red-600",
};

export const STATUS_VLAK: Record<StatusKleur, string> = {
  ok: "border-green-300 bg-green-50 text-green-800",
  opletten: "border-amber-300 bg-amber-50 text-amber-800",
  over: "border-red-300 bg-red-50 text-red-800",
};

export const STATUS_BALK: Record<StatusKleur, string> = {
  ok: "bg-green-600",
  opletten: "bg-amber-500",
  over: "bg-red-600",
};

/** Over begroting (rood) > dreigt over te lopen (oranje) > op schema (groen). */
export function statusVoorResultaat(resultaat: Pick<GeaggregeerdResultaat, "begrootUren" | "werkelijkeUren" | "prognoseUren">): StatusKleur {
  if (resultaat.begrootUren > 0 && resultaat.werkelijkeUren > resultaat.begrootUren) return "over";
  if (resultaat.begrootUren > 0 && resultaat.prognoseUren > resultaat.begrootUren * (1 + SIGNAAL_GRENZEN.prognoseOverschrijdingPercentage / 100)) {
    return "opletten";
  }
  return "ok";
}
