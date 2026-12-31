import { describe, expect, it } from "vitest";
import { aggregeer } from "@/lib/berekeningen/voortgang";
import { berekenSignalenVoorProject, type SignalenInvoer } from "./signalen";

const BASIS: Omit<SignalenInvoer, "resultaat" | "regels"> = {
  projectId: "p1",
  projectNaam: "Testproject",
  status: "actief",
  gemeldeMeldingenData: [],
  inkoopOnvolledigAantal: 0,
  werkbonnenZonderUrenAantal: 0,
  laatsteWerkbonDatum: "2026-12-30",
  vandaag: "2026-12-31",
};

function basisInvoer(overrides: Partial<SignalenInvoer> = {}): SignalenInvoer {
  const regels = overrides.regels ?? [{ begrootUren: 10, voortgangPercentage: 50, werkelijkeUren: 5 }];
  return { ...BASIS, resultaat: aggregeer(regels), regels, ...overrides };
}

describe("berekenSignalenVoorProject", () => {
  it("geeft geen signalen bij een normaal lopend project", () => {
    const signalen = berekenSignalenVoorProject(basisInvoer());
    expect(signalen).toEqual([]);
  });

  it("'over begroting': werkelijke uren hoger dan begroot", () => {
    const signalen = berekenSignalenVoorProject(basisInvoer({ regels: [{ begrootUren: 10, voortgangPercentage: 100, werkelijkeUren: 15 }] }));
    expect(signalen.map((s) => s.type)).toContain("over_begroting");
  });

  it("geen 'over begroting' als er niets begroot is", () => {
    const signalen = berekenSignalenVoorProject(basisInvoer({ regels: [{ begrootUren: 0, voortgangPercentage: 100, werkelijkeUren: 15 }] }));
    expect(signalen.map((s) => s.type)).not.toContain("over_begroting");
  });

  it("'dreigt over te lopen': prognose > 10% boven begroot", () => {
    // begroot 10, 50% voortgang, 6 uur werkelijk -> prognose 12 (6/0.5), 20% boven begroot.
    const signalen = berekenSignalenVoorProject(basisInvoer({ regels: [{ begrootUren: 10, voortgangPercentage: 50, werkelijkeUren: 6 }] }));
    expect(signalen.map((s) => s.type)).toContain("dreigt_over_te_lopen");
  });

  it("'uren zonder voortgang': >=50% van begrote uren gebruikt, 0% voortgang", () => {
    const signalen = berekenSignalenVoorProject(basisInvoer({ regels: [{ begrootUren: 10, voortgangPercentage: 0, werkelijkeUren: 6 }] }));
    const signaal = signalen.find((s) => s.type === "uren_zonder_voortgang");
    expect(signaal?.aantal).toBe(1);
  });

  it("'voortgang zonder uren': 100% voortgang, 0 uur geboekt", () => {
    const signalen = berekenSignalenVoorProject(basisInvoer({ regels: [{ begrootUren: 10, voortgangPercentage: 100, werkelijkeUren: 0 }] }));
    const signaal = signalen.find((s) => s.type === "voortgang_zonder_uren");
    expect(signaal?.aantal).toBe(1);
  });

  it("'begroting ontbreekt': uren of voortgang maar 0 begroot", () => {
    const signalen = berekenSignalenVoorProject(basisInvoer({ regels: [{ begrootUren: 0, voortgangPercentage: 0, werkelijkeUren: 3 }] }));
    const signaal = signalen.find((s) => s.type === "begroting_ontbreekt");
    expect(signaal?.aantal).toBe(1);
  });

  it("'werkbon zonder uren' komt rechtstreeks uit de meegegeven teller", () => {
    const signalen = berekenSignalenVoorProject(basisInvoer({ werkbonnenZonderUrenAantal: 2 }));
    const signaal = signalen.find((s) => s.type === "werkbon_zonder_uren");
    expect(signaal?.aantal).toBe(2);
  });

  it("'meerwerk open': langer dan 3 dagen op 'gemeld'", () => {
    const signalen = berekenSignalenVoorProject(basisInvoer({ gemeldeMeldingenData: ["2026-12-26T10:00:00Z"] })); // 5 dagen terug
    const signaal = signalen.find((s) => s.type === "meerwerk_open");
    expect(signaal?.aantal).toBe(1);
    expect(signaal?.link).toBe("/kantoor");
  });

  it("geen 'meerwerk open' binnen 3 dagen", () => {
    const signalen = berekenSignalenVoorProject(basisInvoer({ gemeldeMeldingenData: ["2026-12-29T10:00:00Z"] })); // 2 dagen terug
    expect(signalen.map((s) => s.type)).not.toContain("meerwerk_open");
  });

  it("'inkoop onvolledig' komt rechtstreeks uit de meegegeven teller", () => {
    const signalen = berekenSignalenVoorProject(basisInvoer({ inkoopOnvolledigAantal: 3 }));
    const signaal = signalen.find((s) => s.type === "inkoop_onvolledig");
    expect(signaal?.aantal).toBe(3);
  });

  it("'stil project': lopend, geen werkbon in de laatste 7 dagen", () => {
    const signalen = berekenSignalenVoorProject(basisInvoer({ laatsteWerkbonDatum: "2026-12-20" })); // 11 dagen terug
    expect(signalen.map((s) => s.type)).toContain("stil_project");
  });

  it("'stil project' ook als er nog nooit een werkbon is geweest", () => {
    const signalen = berekenSignalenVoorProject(basisInvoer({ laatsteWerkbonDatum: null }));
    expect(signalen.map((s) => s.type)).toContain("stil_project");
  });

  it("geen 'stil project' voor een opgeleverd/gearchiveerd project", () => {
    const signalen = berekenSignalenVoorProject(basisInvoer({ status: "opgeleverd", laatsteWerkbonDatum: null }));
    expect(signalen.map((s) => s.type)).not.toContain("stil_project");
  });
});
