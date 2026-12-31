"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Kaart } from "@/components/Kaart";
import { Voortgangsbalk } from "@/components/Voortgangsbalk";
import type { ProjectenLijstRij, ProjectStatus } from "@/lib/projecten/types";

const RECENT_KEY = "werkbon-recente-projecten";
const MAX_RECENT = 5;

const STATUS_LABELS: Record<ProjectStatus, string> = {
  gepland: "Gepland",
  actief: "Actief",
  opgeleverd: "Opgeleverd",
  gearchiveerd: "Gearchiveerd",
};

function fmt(n: number): string {
  return n.toLocaleString("nl-NL", { maximumFractionDigits: 1 });
}

function leesRecent(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function registreerBezoek(projectId: string) {
  try {
    const huidig = leesRecent().filter((id) => id !== projectId);
    localStorage.setItem(RECENT_KEY, JSON.stringify([projectId, ...huidig].slice(0, MAX_RECENT)));
  } catch {
    // localStorage niet beschikbaar -- geen "laatst gebruikt"-sortering, niet blokkerend
  }
}

export function ProjectenClient({ projecten }: { projecten: ProjectenLijstRij[] }) {
  const [zoek, setZoek] = useState("");
  const [statusFilter, setStatusFilter] = useState<"lopend" | ProjectStatus | "alle">("lopend");
  // Lazy init i.p.v. een effect -- leesRecent() geeft op de server toch [] terug.
  const [recent] = useState<string[]>(() => leesRecent());

  const gefilterd = useMemo(() => {
    const q = zoek.trim().toLowerCase();
    return projecten.filter((p) => {
      if (statusFilter === "alle") {
        // alles
      } else if (statusFilter === "lopend") {
        if (p.status !== "gepland" && p.status !== "actief") return false;
      } else if (p.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return p.naam.toLowerCase().includes(q) || (p.adres ?? "").toLowerCase().includes(q);
    });
  }, [projecten, zoek, statusFilter]);

  const gesorteerd = useMemo(() => {
    const recentIndex = new Map(recent.map((id, i) => [id, i]));
    return [...gefilterd].sort((a, b) => {
      const ra = recentIndex.get(a.id);
      const rb = recentIndex.get(b.id);
      if (ra != null && rb != null) return ra - rb;
      if (ra != null) return -1;
      if (rb != null) return 1;
      return a.naam.localeCompare(b.naam);
    });
  }, [gefilterd, recent]);

  return (
    <div className="flex flex-col gap-3 p-4">
      <input
        className="input"
        placeholder="Zoek op naam of adres…"
        value={zoek}
        onChange={(e) => setZoek(e.target.value)}
      />

      <div className="flex flex-wrap gap-1.5">
        {(["lopend", "gepland", "actief", "opgeleverd", "gearchiveerd", "alle"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`min-h-[44px] rounded-full border px-3 text-xs font-semibold ${
              statusFilter === s ? "border-donker bg-donker text-white" : "border-[#CFCCC5] bg-white text-donker"
            }`}
          >
            {s === "lopend" ? "Lopend" : s === "alle" ? "Alle" : STATUS_LABELS[s]}
          </button>
        ))}
      </div>

      {gesorteerd.length === 0 && (
        <Kaart>
          <p className="text-sm text-donker/60">
            {projecten.length === 0 ? "Nog geen projecten." : "Geen projecten gevonden -- pas de zoekterm of het filter aan."}
          </p>
        </Kaart>
      )}

      {gesorteerd.map((p) => (
        <Link
          key={p.id}
          href={`/project/${p.id}/werkbon`}
          onClick={() => registreerBezoek(p.id)}
          className="card flex flex-col gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-base font-semibold">{p.naam}</span>
            {recent[0] === p.id && (
              <span className="shrink-0 rounded-full bg-achtergrond px-2 py-0.5 text-[11px] font-semibold text-donker/60">Recent</span>
            )}
          </div>
          {p.adres && <span className="text-sm text-donker/60">{p.adres}</span>}
          <Voortgangsbalk percentage={p.voortgangPercentage} />
          <div className="flex flex-wrap justify-between gap-1 text-xs text-donker/60">
            <span>{p.voortgangPercentage != null ? `${fmt(p.voortgangPercentage)}% voortgang` : "Nog geen voortgang"}</span>
            <span>{p.laatsteWerkbonDatum ? `Laatste werkbon: ${p.laatsteWerkbonDatum}` : "Nog geen werkbon"}</span>
            <span>{p.openMeerwerkAantal} open meerwerk</span>
          </div>
        </Link>
      ))}
    </div>
  );
}
