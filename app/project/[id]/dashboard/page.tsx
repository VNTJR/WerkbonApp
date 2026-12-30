import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { laadDashboardData } from "@/lib/dashboard/laadDashboardData";

function fmt(n: number): string {
  return n.toLocaleString("nl-NL", { maximumFractionDigits: 1 });
}

export default async function DashboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const data = await laadDashboardData(supabase, id);

  const verschilUren = data.totaalWerkelijkeUren - data.totaalBegrootUren;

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
        <section className="grid grid-cols-2 gap-3">
          <div className="card flex flex-col gap-1">
            <span className="text-xs font-semibold text-donker/60">GEMIDDELDE VOORTGANG</span>
            <span className="text-2xl font-bold">{data.totaalPercentage != null ? `${fmt(data.totaalPercentage)}%` : "—"}</span>
          </div>
          <div className="card flex flex-col gap-1">
            <span className="text-xs font-semibold text-donker/60">UREN BEGROOT / WERKELIJK</span>
            <span className="text-2xl font-bold">
              {fmt(data.totaalBegrootUren)} / {fmt(data.totaalWerkelijkeUren)}
            </span>
            <span className={`text-xs font-semibold ${verschilUren > 0 ? "text-red-600" : "text-green-600"}`}>
              {verschilUren > 0 ? "+" : ""}
              {fmt(verschilUren)} uur t.o.v. begroot
            </span>
          </div>
          <div className="card col-span-2 flex flex-col gap-1">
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
                <span className="text-sm font-bold">{g.gemiddeldePercentage != null ? `${fmt(g.gemiddeldePercentage)}%` : "—"}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[#E7E5E0]">
                <div className="h-2 rounded-full bg-donker" style={{ width: `${g.gemiddeldePercentage ?? 0}%` }} />
              </div>
              <span className="text-xs text-donker/60">
                {fmt(g.begrootUren)} uur begroot · {fmt(g.werkelijkeUren)} uur werkelijk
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
