import { describe, expect, it } from "vitest";
import { bouwNaslagCsv } from "./exportCsv";
import type { NaslagSoortOverzicht } from "./types";

function overzicht(overrides: Partial<NaslagSoortOverzicht>): NaslagSoortOverzicht {
  return {
    soortWerkId: "s1",
    soortWerkNaam: "Stucwerk",
    aantalPosten: 5,
    aantalProjecten: 4,
    begrootUren: 100,
    werkelijkeUren: 112.5,
    afwijkingPercentage: 12.5,
    perEenheid: [{ eenheid: "m²", aantalPosten: 5, urenPerEenheid: 1.5 }],
    teWeinigGegevens: false,
    regels: [],
    ...overrides,
  };
}

describe("bouwNaslagCsv", () => {
  it("gebruikt puntkomma als scheidingsteken en komma als decimaalteken", () => {
    const csv = bouwNaslagCsv([overzicht({})]);
    const regels = csv.split("\r\n");
    expect(regels[0]).toContain(";");
    expect(regels[1]).toContain("112,5"); // werkelijke uren
    expect(regels[1]).toContain("1,5"); // uren per eenheid
    expect(regels[1]).not.toContain("112.5");
  });

  it("schrijft één regel per eenheid als er meerdere eenheden zijn", () => {
    const csv = bouwNaslagCsv([
      overzicht({
        perEenheid: [
          { eenheid: "m²", aantalPosten: 3, urenPerEenheid: 1.5 },
          { eenheid: "m¹", aantalPosten: 2, urenPerEenheid: 0.5 },
        ],
      }),
    ]);
    expect(csv.split("\r\n")).toHaveLength(3); // kop + 2 eenheid-regels
  });

  it("schrijft toch één regel als er geen eenheid-gegevens zijn", () => {
    const csv = bouwNaslagCsv([overzicht({ perEenheid: [] })]);
    expect(csv.split("\r\n")).toHaveLength(2);
  });

  it("laat afwijking leeg bij te weinig gegevens", () => {
    const csv = bouwNaslagCsv([overzicht({ afwijkingPercentage: null, perEenheid: [] })]);
    const kolommen = csv.split("\r\n")[1].split(";");
    expect(kolommen[5]).toBe("");
  });
});
