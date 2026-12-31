import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { laadDashboardData } from "@/lib/dashboard/laadDashboardData";
import { Voortgangsbalk } from "@/components/Voortgangsbalk";
import { STATUS_TEKST, statusVoorResultaat } from "@/lib/ui/statuskleuren";

function fmt(n: number): string {
  return n.toLocaleString("nl-NL", { maximumFractionDigits: 1 });
}

export default async function DashboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const data = await laadDashboardData(supabase, id);
  const { resultaat } = data;
  const status = statusVoorResultaat(resultaat);

  return (
    <div className="min-h-screen pb-6">
      <header className="flex flex-col gap-1.5 bg-donker px-5 pb-5 pt-6 text-white">
        <Link href={`/project/${id}/werkbon`} className="flex items-center gap-1 self-start text-sm font-semibold text-white/70">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Terug naar werkbon
        </Link>
        <span className="text-xl font-bold">{data.project.naam}</span>
        <span className="text-sm text-white/60">Dashboard</span>
      </header>

      <main className="flex flex-col gap-4 p-4">
        {data.urenOntbrekenWaarschuwing && (
          <div className="card flex items-center gap-2 border border-amber-300 bg-amber-50 text-sm font-medium text-amber-800">
            Let op: bij minstens één werkbon was iemand aanwezig, maar zijn er geen uren geboekt. Waarschijnlijk vergeten.
          </div>
        )}

        <section className="grid grid-cols-2 gap-3">
          <div className="card flex flex-col gap-1">
            <span className="text-xs font-semibold text-donker/60">
              VOORTGANG{!resultaat.gewogen ? " (niet gewogen)" : ""}
            </span>
            <span className="text-2xl font-bold">
              {resultaat.voortgangPercentage != null ? `${fmt(resultaat.voortgangPercentage)}%` : "—"}
            </span>
            {resultaat.aantalZonderBegroting > 0 && (
              <span className="text-xs text-donker/60">
                {resultaat.aantalZonderBegroting} post(en) zonder begroting, niet meegeteld
              </span>
            )}
          </div>
          <div className="card flex flex-col gap-1">
            <span className="text-xs font-semibold text-donker/60">UREN WERKELIJK / BEGROOT</span>
            <span className="text-2xl font-bold">
              {fmt(resultaat.werkelijkeUren)} / {fmt(resultaat.begrootUren)}
            </span>
            <span className={`text-xs font-semibold ${STATUS_TEKST[status]}`}>
              {resultaat.verschilTotNu >= 0
                ? `${fmt(resultaat.verschilTotNu)} uur voor op begroting`
                : `${fmt(Math.abs(resultaat.verschilTotNu))} uur over begroting`}
            </span>
          </div>
          <div className="card flex flex-col gap-1">
            <span className="text-xs font-semibold text-donker/60">PROGNOSE UREN</span>
            <span className="text-2xl font-bold">{fmt(resultaat.prognoseUren)}</span>
          </div>
          <div className="card flex flex-col gap-1">
            <span className="text-xs font-semibold text-donker/60">OPEN MEERWERK</span>
            <span className="text-2xl font-bold">{data.openMeerwerkAantal}</span>
          </div>
          <div className="card flex flex-col gap-1">
            <span className="text-xs font-semibold text-donker/60">TOTAAL INKOOP</span>
            <span className="text-2xl font-bold">
              {data.totaalInkoop.toLocaleString("nl-NL", { style: "currency", currency: "EUR" })}
            </span>
            <span className="text-xs text-donker/60">excl. btw</span>
          </div>
          <div className="card flex flex-col gap-1">
            <span className="text-xs font-semibold text-donker/60">REGIE-UREN OP MEERWERK</span>
            <span className="text-2xl font-bold">{fmt(data.regieUrenMeerwerk)} uur</span>
          </div>
        </section>

        <section className="card flex flex-col gap-4">
          <h2 className="text-base font-bold">Per titelblok</h2>
          {data.groepen.length === 0 && <p className="text-sm text-donker/60">Nog geen arbeidsregels met voortgang of uren.</p>}
          {data.groepen.map((g) => (
            <div key={g.id} className="flex flex-col gap-2 border-b border-[#E7E5E0] pb-3 last:border-0 last:pb-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{g.label}</span>
                <span className="text-sm font-bold">
                  {g.resultaat.voortgangPercentage != null ? `${fmt(g.resultaat.voortgangPercentage)}%` : "—"}
                  {!g.resultaat.gewogen ? " (niet gewogen)" : ""}
                </span>
              </div>
              <Voortgangsbalk percentage={g.resultaat.voortgangPercentage} status={statusVoorResultaat(g.resultaat)} />
              <span className="text-xs text-donker/60">
                {fmt(g.resultaat.werkelijkeUren)} / {fmt(g.resultaat.begrootUren)} uur · prognose {fmt(g.resultaat.prognoseUren)} uur
              </span>
              <div className="flex flex-col gap-1 pt-1">
                {g.regels.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 text-xs text-donker/70">
                    <span className="truncate">{r.omschrijving}</span>
                    <span className="whitespace-nowrap">
                      {r.percentage != null ? `${r.percentage}%` : "—"} · {fmt(r.werkelijkeUren)}/{fmt(r.begrootUren)} uur
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
