import { describe, expect, it } from "vitest";
import { berekenNaslagOverzicht, type RuweNaslagRegel } from "./berekenOverzicht";

function regel(overrides: Partial<RuweNaslagRegel>): RuweNaslagRegel {
  return {
    offerteRegelId: "r" + Math.random(),
    omschrijving: "Test",
    projectId: "p1",
    projectNaam: "Project 1",
    soortWerkId: "s1",
    soortWerkNaam: "Stucwerk",
    begrootUren: 10,
    werkelijkeUren: 10,
    percentage: 100,
    hoeveelheid: 20,
    eenheid: "m²",
    uitgesloten: false,
    uitsluitReden: null,
    ...overrides,
  };
}

describe("berekenNaslagOverzicht", () => {
  it("telt alleen posten op 100% met geboekte uren en begroting mee", () => {
    const regels = [
      regel({ projectId: "p1" }),
      regel({ projectId: "p2", percentage: 50 }), // telt niet mee: niet 100%
      regel({ projectId: "p3", werkelijkeUren: 0 }), // telt niet mee: geen uren
      regel({ projectId: "p4", begrootUren: 0 }), // telt niet mee: geen begroting
      regel({ projectId: "p5", uitgesloten: true }), // telt niet mee: uitgesloten
    ];
    const [overzicht] = berekenNaslagOverzicht(regels);
    expect(overzicht.aantalPosten).toBe(1);
    expect(overzicht.regels).toHaveLength(5); // alle 5 wel zichtbaar voor de drill-down
  });

  it("'te weinig gegevens' bij minder dan 3 projecten", () => {
    const regels = [regel({ projectId: "p1" }), regel({ projectId: "p2" })];
    const [overzicht] = berekenNaslagOverzicht(regels);
    expect(overzicht.teWeinigGegevens).toBe(true);
    expect(overzicht.afwijkingPercentage).toBeNull();
  });

  it("berekent de afwijking in procent vanaf 3 projecten", () => {
    const regels = [
      regel({ projectId: "p1", begrootUren: 10, werkelijkeUren: 12 }),
      regel({ projectId: "p2", begrootUren: 10, werkelijkeUren: 12 }),
      regel({ projectId: "p3", begrootUren: 10, werkelijkeUren: 12 }),
    ];
    const [overzicht] = berekenNaslagOverzicht(regels);
    expect(overzicht.teWeinigGegevens).toBe(false);
    expect(overzicht.begrootUren).toBe(30);
    expect(overzicht.werkelijkeUren).toBe(36);
    expect(overzicht.afwijkingPercentage).toBeCloseTo(20, 5); // 6/30 * 100
  });

  it("rekent uren per eenheid nooit over verschillende eenheden heen", () => {
    const regels = [
      regel({ projectId: "p1", eenheid: "m²", hoeveelheid: 10, werkelijkeUren: 20 }),
      regel({ projectId: "p2", eenheid: "m²", hoeveelheid: 10, werkelijkeUren: 20 }),
      regel({ projectId: "p3", eenheid: "m¹", hoeveelheid: 5, werkelijkeUren: 5 }),
    ];
    const [overzicht] = berekenNaslagOverzicht(regels);
    const m2 = overzicht.perEenheid.find((e) => e.eenheid === "m²");
    const m1 = overzicht.perEenheid.find((e) => e.eenheid === "m¹");
    expect(m2?.urenPerEenheid).toBeCloseTo(2, 5); // 40 uur / 20 m²
    expect(m1?.urenPerEenheid).toBeCloseTo(1, 5); // 5 uur / 5 m¹
  });

  it("negeert posten zonder hoeveelheid/eenheid voor de per-eenheid-berekening", () => {
    const regels = [
      regel({ projectId: "p1", eenheid: null, hoeveelheid: null }),
      regel({ projectId: "p2" }),
      regel({ projectId: "p3" }),
    ];
    const [overzicht] = berekenNaslagOverzicht(regels);
    expect(overzicht.perEenheid[0].aantalPosten).toBe(2);
  });

  it("groepeert per soort werk", () => {
    const regels = [
      regel({ soortWerkId: "s1", soortWerkNaam: "Stucwerk" }),
      regel({ soortWerkId: "s2", soortWerkNaam: "Tegelwerk" }),
    ];
    const overzicht = berekenNaslagOverzicht(regels);
    expect(overzicht.map((o) => o.soortWerkNaam).sort()).toEqual(["Stucwerk", "Tegelwerk"]);
  });
});
