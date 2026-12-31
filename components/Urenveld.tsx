"use client";

import { useState } from "react";

const STAPPEN = [0.5, 1, 4, 8];
const UREN_STAP = 0.25;

function rondUrenAf(waarde: number): number {
  return Math.max(0, Math.round(waarde / UREN_STAP) * UREN_STAP);
}

/** Accepteert een komma als decimaalteken. */
function parseUrenInvoer(tekst: string): number | null {
  const genormaliseerd = tekst.trim().replace(",", ".");
  if (genormaliseerd === "") return null;
  const n = parseFloat(genormaliseerd);
  return Number.isFinite(n) ? rondUrenAf(n) : null;
}

export function fmtUren(n: number): string {
  return n.toLocaleString("nl-NL", { maximumFractionDigits: 2 });
}

/**
 * Herbruikbare uren-invoer: +½/+1/+4/+8-knoppen, een veld om zelf te typen
 * (komma geaccepteerd, kwartierstappen, nooit negatief) en een wis-knop.
 * `onWijzig` krijgt de HUIDIGE waarde en bepaalt zelf de nieuwe -- zo kan de
 * aanroeper dit op één of op meerdere personen tegelijk toepassen.
 */
export function Urenveld({ onWijzig, onWis }: { onWijzig: (nieuweWaarde: (huidig: number) => number) => void; onWis: () => void }) {
  const [handmatig, setHandmatig] = useState("");

  return (
    <div className="flex flex-wrap items-center gap-1">
      {STAPPEN.map((stap) => (
        <button
          key={stap}
          type="button"
          onClick={() => onWijzig((huidig) => huidig + stap)}
          className="min-h-[44px] rounded-lg border border-[#CFCCC5] bg-white px-2 text-xs font-semibold text-donker"
        >
          +{fmtUren(stap)}
        </button>
      ))}
      <input
        type="text"
        inputMode="decimal"
        placeholder="typ uren"
        value={handmatig}
        onChange={(e) => setHandmatig(e.target.value)}
        onBlur={() => {
          const waarde = parseUrenInvoer(handmatig);
          if (waarde != null) onWijzig(() => waarde);
          setHandmatig("");
        }}
        className="input min-h-[44px] w-20 px-2 py-1 text-xs"
      />
      <button type="button" onClick={onWis} className="min-h-[44px] rounded-lg border border-[#CFCCC5] bg-white px-2 text-xs font-semibold text-donker/70">
        Wis
      </button>
    </div>
  );
}
