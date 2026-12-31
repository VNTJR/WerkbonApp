"use client";

import { useState } from "react";
import { Kaart } from "@/components/Kaart";
import { bouwNaslagCsv } from "@/lib/naslag/exportCsv";
import type { NaslagSoortOverzicht } from "@/lib/naslag/types";

function fmt(n: number): string {
  return n.toLocaleString("nl-NL", { maximumFractionDigits: 1 });
}

function downloadCsv(inhoud: string) {
  const blob = new Blob(["﻿" + inhoud], { type: "text/csv;charset=utf-8;" }); // BOM voor Excel
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `naslag-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function NaslagClient({ overzicht }: { overzicht: NaslagSoortOverzicht[] }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <button type="button" onClick={() => downloadCsv(bouwNaslagCsv(overzicht))} className="btn-secondary text-sm">
          Download CSV
        </button>
      </div>

      {overzicht.length === 0 && (
        <Kaart>
          <p className="text-sm text-donker/60">Nog geen posten gekoppeld aan een soort werk. Begin bij &quot;Posten koppelen&quot;.</p>
        </Kaart>
      )}

      {overzicht.map((o) => {
        const isOpen = !!open[o.soortWerkId];
        return (
          <Kaart key={o.soortWerkId} className="flex flex-col gap-2">
            <button type="button" onClick={() => setOpen((p) => ({ ...p, [o.soortWerkId]: !isOpen }))} className="flex flex-col gap-2 text-left">
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-bold">{o.soortWerkNaam}</span>
                <span className="text-xs text-donker/60">{isOpen ? "▾" : "▸"}</span>
              </div>

              {o.teWeinigGegevens ? (
                <span className="w-fit rounded bg-[#E7E5E0] px-2 py-0.5 text-xs font-semibold text-donker/60">
                  Te weinig gegevens ({o.aantalProjecten} project{o.aantalProjecten === 1 ? "" : "en"})
                </span>
              ) : (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-donker/70">
                  <span>{o.aantalPosten} posten, {o.aantalProjecten} projecten</span>
                  <span>{fmt(o.werkelijkeUren)} / {fmt(o.begrootUren)} uur</span>
                  <span className={o.afwijkingPercentage != null && o.afwijkingPercentage > 0 ? "font-semibold text-red-600" : "font-semibold text-green-700"}>
                    {o.afwijkingPercentage != null ? `${o.afwijkingPercentage > 0 ? "+" : ""}${fmt(o.afwijkingPercentage)}%` : "—"}
                  </span>
                  {o.perEenheid.map((e) => (
                    <span key={e.eenheid}>
                      {fmt(e.urenPerEenheid)} uur/{e.eenheid} ({e.aantalPosten})
                    </span>
                  ))}
                </div>
              )}
            </button>

            {isOpen && (
              <div className="flex flex-col gap-1 border-t border-[#E7E5E0] pt-2">
                {o.regels.map((r) => (
                  <div key={r.offerteRegelId} className="flex items-center justify-between gap-2 text-xs">
                    <span className={`truncate ${r.telMee ? "" : "text-donker/40 line-through"}`}>
                      {r.omschrijving} · {r.projectNaam}
                    </span>
                    <span className="whitespace-nowrap text-donker/60">
                      {r.uitgesloten ? `Uitgesloten: ${r.uitsluitReden}` : `${r.percentage ?? "—"}% · ${fmt(r.werkelijkeUren)}/${fmt(r.begrootUren)} uur`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Kaart>
        );
      })}
    </div>
  );
}
