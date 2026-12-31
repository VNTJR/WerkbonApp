import { describe, expect, it } from "vitest";
import { stelEenheidVoor, stelSoortWerkVoor } from "./voorstel";
import type { SoortWerk } from "./types";

const SOORTEN: SoortWerk[] = [
  { id: "1", naam: "Sloop" },
  { id: "2", naam: "Vloerverwarming" },
  { id: "3", naam: "Stucwerk" },
  { id: "4", naam: "Water en riool" },
  { id: "5", naam: "Elektra" },
  { id: "6", naam: "Dak" },
];

describe("stelSoortWerkVoor", () => {
  it("herkent een duidelijk trefwoord", () => {
    expect(stelSoortWerkVoor("Sloopwerkzaamheden begane grond", SOORTEN)?.naam).toBe("Sloop");
    expect(stelSoortWerkVoor("Stucwerk wanden en plafond", SOORTEN)?.naam).toBe("Stucwerk");
  });

  it("kiest het specifiekere trefwoord vóór het algemenere", () => {
    // "vloerverwarming" moet winnen, niet "water/leiding" via de aanvoer/retourleiding.
    expect(stelSoortWerkVoor("Aanvoer/retourleiding vloerverwarming", SOORTEN)?.naam).toBe("Vloerverwarming");
  });

  it("geeft null zonder herkenbaar trefwoord", () => {
    expect(stelSoortWerkVoor("Diverse werkzaamheden volgens bestek", SOORTEN)).toBeNull();
  });

  it("geeft null als het trefwoord matcht maar die soort niet in de lijst zit", () => {
    const beperkteLijst = SOORTEN.filter((s) => s.naam !== "Sloop");
    expect(stelSoortWerkVoor("Sloopwerkzaamheden", beperkteLijst)).toBeNull();
  });

  it("is niet hoofdlettergevoelig", () => {
    expect(stelSoortWerkVoor("ELEKTRA groepenkast vervangen", SOORTEN)?.naam).toBe("Elektra");
  });
});

describe("stelEenheidVoor", () => {
  it("herkent m² in verschillende schrijfwijzen", () => {
    expect(stelEenheidVoor("m²")).toBe("m²");
    expect(stelEenheidVoor("m2")).toBe("m²");
  });

  it("herkent m¹ in verschillende schrijfwijzen", () => {
    expect(stelEenheidVoor("m¹")).toBe("m¹");
    expect(stelEenheidVoor("m1")).toBe("m¹");
    expect(stelEenheidVoor("m")).toBe("m¹");
  });

  it("herkent stuks in verschillende schrijfwijzen", () => {
    expect(stelEenheidVoor("st")).toBe("stuk");
    expect(stelEenheidVoor("stuks")).toBe("stuk");
  });

  it("geeft null bij onbekende of ontbrekende eenheid", () => {
    expect(stelEenheidVoor("uur")).toBeNull();
    expect(stelEenheidVoor(null)).toBeNull();
  });
});
