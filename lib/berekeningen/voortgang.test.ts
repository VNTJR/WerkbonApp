import { describe, expect, it } from "vitest";
import { aggregeer, berekenRegel, type RegelInvoer } from "./voortgang";

const VOORBEELD: RegelInvoer[] = [
  { begrootUren: 48, voortgangPercentage: 100, werkelijkeUren: 8 }, // Sloop
  { begrootUren: 32, voortgangPercentage: 0, werkelijkeUren: 0 }, // Doorbraak HEA
  { begrootUren: 10, voortgangPercentage: 0, werkelijkeUren: 0 }, // Elektra
  { begrootUren: 12, voortgangPercentage: 75, werkelijkeUren: 2 }, // Waterleiding en riolering
  { begrootUren: 6, voortgangPercentage: 100, werkelijkeUren: 0 }, // Elektragroepen
  { begrootUren: 6, voortgangPercentage: 100, werkelijkeUren: 0 }, // Elektrapunten
  { begrootUren: 0, voortgangPercentage: 100, werkelijkeUren: 0 }, // Aanvoer/retour verdeler
  { begrootUren: 0, voortgangPercentage: 100, werkelijkeUren: 0 }, // Stroom vloerverwarmingspomp
  { begrootUren: 0, voortgangPercentage: 75, werkelijkeUren: 0 }, // Vloerverwarming
  { begrootUren: 8, voortgangPercentage: 0, werkelijkeUren: 4 }, // Verlaagd plafond
  { begrootUren: 4, voortgangPercentage: 100, werkelijkeUren: 2 }, // Sauna
  { begrootUren: 8, voortgangPercentage: 0, werkelijkeUren: 0 }, // Gashaard
];

describe("aggregeer -- rekenvoorbeeld uit de opdracht", () => {
  const resultaat = aggregeer(VOORBEELD);

  it("telt begrote en werkelijke uren correct op", () => {
    expect(resultaat.begrootUren).toBe(134);
    expect(resultaat.werkelijkeUren).toBe(16);
  });

  it("berekent verdiende uren als som(begroot x voortgang)", () => {
    expect(resultaat.verdiendeUren).toBe(73);
  });

  it("berekent de gewogen voortgang", () => {
    expect(resultaat.gewogen).toBe(true);
    expect(resultaat.voortgangPercentage).toBeCloseTo(54.5, 1);
  });

  it("berekent het verschil tot nu toe (positief = voor op schema)", () => {
    expect(resultaat.verschilTotNu).toBe(57);
  });

  it("telt de posten zonder begroting apart, maar laat ze niet meewegen", () => {
    expect(resultaat.aantalZonderBegroting).toBe(3);
    expect(resultaat.aantalPosten).toBe(12);
  });
});

describe("berekenRegel -- prognose per post", () => {
  it("gebruikt werkelijk/voortgang vanaf 25% voortgang mét geboekte uren", () => {
    const { prognoseUren } = berekenRegel({ begrootUren: 10, voortgangPercentage: 50, werkelijkeUren: 20 });
    expect(prognoseUren).toBe(40); // 20 / 0.5
  });

  it("gebruikt max(begroot, werkelijk) onder de 25% voortgang", () => {
    const { prognoseUren } = berekenRegel({ begrootUren: 10, voortgangPercentage: 10, werkelijkeUren: 3 });
    expect(prognoseUren).toBe(10);
  });

  it("gebruikt max(begroot, werkelijk) bij 0% voortgang, ook met al geboekte uren", () => {
    const regel = berekenRegel({ begrootUren: 8, voortgangPercentage: 0, werkelijkeUren: 4 });
    expect(regel.verdiendeUren).toBe(0);
    expect(regel.verschilTotNu).toBe(-4);
    expect(regel.prognoseUren).toBe(8); // max(8, 4)
  });

  it("gebruikt max(begroot, werkelijk) bij voortgang >= 25% zonder geboekte uren", () => {
    const { prognoseUren } = berekenRegel({ begrootUren: 10, voortgangPercentage: 100, werkelijkeUren: 0 });
    expect(prognoseUren).toBe(10);
  });

  it("laat meer werkelijke uren dan begroot zien in het verschil en de prognose", () => {
    const regel = berekenRegel({ begrootUren: 10, voortgangPercentage: 100, werkelijkeUren: 15 });
    expect(regel.verschilTotNu).toBe(-5);
    expect(regel.prognoseUren).toBe(15); // werkelijk/1.0, gelijk aan max(10,15)
  });
});

describe("aggregeer -- randgevallen", () => {
  it("geeft null-voortgang bij geen posten", () => {
    const resultaat = aggregeer([]);
    expect(resultaat.voortgangPercentage).toBeNull();
    expect(resultaat.begrootUren).toBe(0);
    expect(resultaat.aantalPosten).toBe(0);
  });

  it("valt terug op het ongewogen gemiddelde als alle begrote uren 0 zijn", () => {
    const resultaat = aggregeer([
      { begrootUren: 0, voortgangPercentage: 100, werkelijkeUren: 2 },
      { begrootUren: 0, voortgangPercentage: 50, werkelijkeUren: 1 },
      { begrootUren: 0, voortgangPercentage: 0, werkelijkeUren: 0 },
    ]);
    expect(resultaat.gewogen).toBe(false);
    expect(resultaat.voortgangPercentage).toBeCloseTo(50, 5); // (100+50+0)/3
    expect(resultaat.aantalZonderBegroting).toBe(3);
  });

  it("geeft een negatief verschil bij 0% voortgang met al geboekte uren", () => {
    const resultaat = aggregeer([{ begrootUren: 10, voortgangPercentage: 0, werkelijkeUren: 3 }]);
    expect(resultaat.verdiendeUren).toBe(0);
    expect(resultaat.verschilTotNu).toBe(-3);
  });

  it("laat de prognose boven het begrote aantal uitkomen bij meer uren dan begroot", () => {
    const resultaat = aggregeer([{ begrootUren: 10, voortgangPercentage: 50, werkelijkeUren: 20 }]);
    expect(resultaat.prognoseUren).toBeGreaterThan(resultaat.begrootUren);
    expect(resultaat.prognoseUren).toBe(40);
  });
});
