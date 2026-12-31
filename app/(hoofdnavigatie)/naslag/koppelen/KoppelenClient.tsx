"use client";

import { useMemo, useState } from "react";
import { Kaart } from "@/components/Kaart";
import { Keuzeknoppen } from "@/components/Keuzeknoppen";
import { Label } from "@/components/Label";
import { legNaslagVast, sluitPostUit } from "@/lib/naslag/actions";
import { stelEenheidVoor, stelSoortWerkVoor } from "@/lib/naslag/voorstel";
import type { KoppelData } from "@/lib/naslag/laadKoppelData";
import type { NaslagEenheid } from "@/lib/naslag/types";

const EENHEID_OPTIES: { waarde: NaslagEenheid; label: string }[] = [
  { waarde: "m²", label: "m²" },
  { waarde: "m¹", label: "m¹" },
  { waarde: "stuk", label: "Stuk" },
];

export function KoppelenClient({ data }: { data: KoppelData }) {
  const [wachtrij, setWachtrij] = useState(data.onbekoppeldePosten);
  const [uitsluitenTonen, setUitsluitenTonen] = useState(false);
  const [reden, setReden] = useState("");
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  const totaalAantal = data.onbekoppeldePosten.length;
  const huidige = wachtrij[0] ?? null;

  const voorgesteldeSoort = useMemo(
    () => (huidige ? stelSoortWerkVoor(huidige.omschrijving, data.soortenWerk) : null),
    [huidige, data.soortenWerk]
  );
  const voorgesteldeEenheid = useMemo(() => (huidige ? stelEenheidVoor(huidige.eenheid) : null), [huidige]);

  const [soortWerkId, setSoortWerkId] = useState<string | null>(null);
  const [hoeveelheid, setHoeveelheid] = useState("");
  const [eenheid, setEenheid] = useState<NaslagEenheid | null>(null);
  // "key" op de kaart (zie render) zorgt dat dit bij een nieuwe post opnieuw begint.

  function volgende() {
    setWachtrij((prev) => prev.slice(1));
    setSoortWerkId(null);
    setHoeveelheid("");
    setEenheid(null);
    setUitsluitenTonen(false);
    setReden("");
  }

  async function bevestigen() {
    if (!huidige || !soortWerkId) return setFout("Kies een soort werk.");
    setBezig(true);
    setFout(null);
    try {
      await legNaslagVast(huidige.id, soortWerkId, hoeveelheid ? parseFloat(hoeveelheid.replace(",", ".")) : null, eenheid);
      volgende();
    } catch (err) {
      setFout(err instanceof Error ? err.message : "Vastleggen mislukt");
    } finally {
      setBezig(false);
    }
  }

  async function uitsluiten() {
    if (!huidige || !reden.trim()) return setFout("Geef een reden op.");
    setBezig(true);
    setFout(null);
    try {
      await sluitPostUit(huidige.id, reden.trim());
      volgende();
    } catch (err) {
      setFout(err instanceof Error ? err.message : "Uitsluiten mislukt");
    } finally {
      setBezig(false);
    }
  }

  if (!huidige) {
    return (
      <Kaart>
        <p className="text-sm text-donker/60">
          {totaalAantal === 0 ? "Alle arbeidsposten zijn al gekoppeld." : "Klaar! Alle posten uit deze lijst zijn gekoppeld of uitgesloten."}
        </p>
      </Kaart>
    );
  }

  const soort = soortWerkId ?? voorgesteldeSoort?.id ?? null;
  const gekozenEenheid = eenheid ?? voorgesteldeEenheid;
  const gekozenHoeveelheid = hoeveelheid || (huidige.begrootAantal != null ? String(huidige.begrootAantal) : "");

  return (
    <Kaart className="flex flex-col gap-4">
      <div className="flex items-center justify-between text-xs font-semibold text-donker/60">
        <span>
          {totaalAantal - wachtrij.length + 1} van {totaalAantal}
        </span>
        <span>{huidige.projectNaam}</span>
      </div>

      <div>
        <span className="text-xs font-semibold text-donker/60">{huidige.groepLabel}</span>
        <p className="text-base font-semibold">{huidige.omschrijving}</p>
        {huidige.begrootAantal != null && (
          <span className="text-xs text-donker/60">
            Begroot: {huidige.begrootAantal} {huidige.eenheid ?? ""}
          </span>
        )}
      </div>

      {!uitsluitenTonen ? (
        <>
          <div>
            <Label>Soort werk</Label>
            <Keuzeknoppen
              opties={data.soortenWerk.map((s) => ({ waarde: s.id, label: s.naam }))}
              waarde={soort}
              onKies={setSoortWerkId}
            />
          </div>

          <div className="flex gap-2">
            <div className="flex-1">
              <Label>Hoeveelheid (optioneel)</Label>
              <input
                className="input"
                inputMode="decimal"
                placeholder="0"
                value={gekozenHoeveelheid}
                onChange={(e) => setHoeveelheid(e.target.value)}
              />
            </div>
            <div className="flex-[2]">
              <Label>Eenheid (optioneel)</Label>
              <Keuzeknoppen opties={EENHEID_OPTIES} waarde={gekozenEenheid} onKies={setEenheid} />
            </div>
          </div>

          {fout && <p className="text-sm text-red-600">{fout}</p>}

          <div className="flex gap-2">
            <button type="button" onClick={() => setUitsluitenTonen(true)} className="btn-secondary flex-1 text-sm">
              Uitsluiten
            </button>
            <button type="button" disabled={bezig || !soort} onClick={bevestigen} className="btn-primary flex-[2]">
              {bezig ? "Bezig..." : "Bevestigen"}
            </button>
          </div>
        </>
      ) : (
        <>
          <div>
            <Label>Reden voor uitsluiten</Label>
            <textarea
              rows={2}
              className="input resize-none"
              placeholder="Bijv. uren niet volledig geregistreerd"
              value={reden}
              onChange={(e) => setReden(e.target.value)}
            />
          </div>
          {fout && <p className="text-sm text-red-600">{fout}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setUitsluitenTonen(false)} className="btn-secondary flex-1 text-sm">
              Terug
            </button>
            <button type="button" disabled={bezig} onClick={uitsluiten} className="btn-primary flex-[2]">
              {bezig ? "Bezig..." : "Bevestig uitsluiten"}
            </button>
          </div>
        </>
      )}
    </Kaart>
  );
}
