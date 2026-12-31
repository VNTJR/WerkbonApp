import type { Config } from "tailwindcss";

/**
 * Fase 3 ("leg kleuren, afstanden en tekstgroottes op één plek vast"):
 *
 * KLEUREN
 * - donker (#1B1F24): koppen, hoofdtekst.
 * - accent (#C2410C, roestbruin): primaire actieknoppen, links -- NOOIT als
 *   waarschuwingskleur (zie lib/ui/statuskleuren.ts).
 * - achtergrond (#F4F3EF): paginafond.
 * - wit: kaarten (.card).
 * - Statuskleuren (groen/oranje/rood): zie lib/ui/statuskleuren.ts -- altijd
 *   samen met tekst of een icoon, nooit kleur alleen.
 *
 * AFSTANDEN -- Tailwinds standaardschaal, in deze app steeds dezelfde stappen:
 * - gap-1/gap-1.5/gap-2 binnen een regel (knoppen, chips).
 * - gap-3/gap-4 tussen velden/secties binnen een kaart.
 * - p-4 als schermmarge (<main>), p-3 binnen een kaart-in-kaart.
 *
 * TEKSTGROOTTES:
 * - text-xs: labels, bijschriften, chips.
 * - text-sm: body-tekst, formuliervelden.
 * - text-base: knoppen, paginatitels in kaarten.
 * - text-lg/text-xl: koppen in de donkere header.
 * - text-2xl: kerncijfers op een dashboard.
 *
 * Gebruik voor nieuwe schermen de componenten in components/ (Kaart, Knop,
 * Keuzeknoppen, Label, Voortgangsbalk, Urenveld, FotoKnop) i.p.v. deze
 * waarden opnieuw met de hand te typen.
 */
const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        donker: "#1B1F24",
        accent: "#C2410C",
        achtergrond: "#F4F3EF",
      },
      fontFamily: {
        sans: ["Inter", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
