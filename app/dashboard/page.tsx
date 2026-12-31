import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { laadTotaalDashboardData } from "@/lib/dashboard-totaal/laadTotaalDashboardData";
import { SIGNAAL_GRENZEN } from "@/lib/berekeningen/config";
import { SIGNAAL_LABELS, type ProjectRegel, type ProjectStatus } from "@/lib/dashboard-totaal/types";

function fmt(n: number): string {
  return n.toLocaleString("nl-NL", { maximumFractionDigits: 1 });
}
function fmtEuro(n: number): string {
  return n.toLocaleString("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
}

const STATUS_LABELS: Record<ProjectStatus, string> = {
  gepland: "Gepland",
  actief: "Actief",
  opgeleverd: "Opgeleverd",
  gearchiveerd: "Gearchiveerd",
};

type SortVeld = "naam" | "voortgang" | "verschil" | "prognose" | "meerwerk" | "inkoop" | "laatste";

function sorteerProjecten(projecten: ProjectRegel[], sort: SortVeld, dir: "asc" | "desc"): ProjectRegel[] {
  const factor = dir === "asc" ? 1 : -1;
  const waarde = (p: ProjectRegel): number | string => {
    switch (sort) {
      case "voortgang":
        return p.resultaat.voortgangPercentage ?? -1;
      case "verschil":
        return p.resultaat.verschilTotNu;
      case "prognose":
        return p.resultaat.prognoseUren;
      case "meerwerk":
        return p.openMeerwerkAantal;
      case "inkoop":
        return p.inkoopTotaal;
      case "laatste":
        return p.laatsteWerkbonDatum ?? "";
      default:
        return p.naam.toLowerCase();
    }
  };
  return [...projecten].sort((a, b) => {
    const av = waarde(a);
    const bv = waarde(b);
    if (av < bv) return -1 * factor;
    if (av > bv) return 1 * factor;
    return 0;
  });
}

export default async function TotaalDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; alleSignalen?: string; status?: string; sort?: string; dir?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();

  const { data: rol } = await supabase.rpc("huidige_rol");
  if (rol === "veld") redirect("/projecten");

  const weekOffset = params.week ? parseInt(params.week, 10) || 0 : 0;
  const data = await laadTotaalDashboardData(supabase, weekOffset);

  const toonAlleSignalen = params.alleSignalen === "1";
  const signalenOmTeTonen = toonAlleSignalen ? data.alleSignalen : data.alleSignalen.slice(0, SIGNAAL_GRENZEN.maxSignalenOpDashboard);

  const statusFilter = params.status ?? "lopend";
  const projectenGefilterd = data.projecten.filter((p) => {
    if (statusFilter === "alle") return true;
    if (statusFilter === "lopend") return p.status === "gepland" || p.status === "actief";
    return p.status === statusFilter;
  });

  const sort = (params.sort as SortVeld) ?? "naam";
  const dir = params.dir === "desc" ? "desc" : "asc";
  const projectenGesorteerd = sorteerProjecten(projectenGefilterd, sort, dir);

  function sorteerLink(veld: SortVeld): string {
    const nieuweDir = sort === veld && dir === "asc" ? "desc" : "asc";
    return `/dashboard?${new URLSearchParams({ ...(statusFilter !== "lopend" ? { status: statusFilter } : {}), sort: veld, dir: nieuweDir }).toString()}`;
  }
  function statusLink(waarde: string): string {
    return `/dashboard?${new URLSearchParams({ ...(waarde !== "lopend" ? { status: waarde } : {}), ...(sort !== "naam" ? { sort, dir } : {}) }).toString()}`;
  }

  return (
    <div className="min-h-screen pb-6">
      <header className="flex flex-col gap-1.5 bg-donker px-5 pb-5 pt-6 text-white">
        <Link href="/projecten" className="flex items-center gap-1 self-start text-sm font-semibold text-white/70">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Terug naar projecten
        </Link>
        <span className="text-xl font-bold">Dashboard</span>
      </header>

      <main className="flex flex-col gap-4 p-4">
        {/* 1. Vier cijfers */}
        <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="card flex flex-col gap-1">
            <span className="text-xs font-semibold text-donker/60">LOPENDE PROJECTEN</span>
            <span className="text-2xl font-bold">{data.cijfers.lopendeProjecten}</span>
          </div>
          <div className="card flex flex-col gap-1">
            <span className="text-xs font-semibold text-donker/60">UREN DEZE WEEK</span>
            <span className="text-2xl font-bold">{fmt(data.cijfers.urenDezeWeek)}</span>
          </div>
          <div className="card flex flex-col gap-1">
            <span className="text-xs font-semibold text-donker/60">OPEN MEERWERKMELDINGEN</span>
            <span className="text-2xl font-bold">{data.cijfers.openMeerwerkmeldingen}</span>
          </div>
          <div className="card flex flex-col gap-1">
            <span className="text-xs font-semibold text-donker/60">INKOOP DEZE MAAND</span>
            <span className="text-2xl font-bold">{fmtEuro(data.cijfers.inkoopDezeMaandExclBtw)}</span>
            <span className="text-xs text-donker/60">excl. btw</span>
          </div>
        </section>

        {/* 2. Aandacht nodig */}
        <section className="card flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Aandacht nodig</h2>
            {data.alleSignalen.length > SIGNAAL_GRENZEN.maxSignalenOpDashboard && (
              <Link
                href={toonAlleSignalen ? "/dashboard" : "/dashboard?alleSignalen=1"}
                className="text-xs font-semibold text-accent underline"
              >
                {toonAlleSignalen ? "Toon minder" : `Toon alles (${data.alleSignalen.length})`}
              </Link>
            )}
          </div>
          {signalenOmTeTonen.length === 0 && <p className="text-sm text-donker/60">Geen signalen -- alles loopt gelijk op.</p>}
          <div className="flex flex-col gap-2">
            {signalenOmTeTonen.map((s, i) => (
              <Link
                key={`${s.type}-${s.projectId}-${i}`}
                href={s.link}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E7E5E0] px-3 py-2 text-sm hover:border-accent"
              >
                <span>
                  <span className="font-semibold">{SIGNAAL_LABELS[s.type]}</span>
                  <span className="text-donker/60"> · {s.projectNaam}</span>
                  {s.aantal != null && <span className="text-donker/60"> ({s.aantal})</span>}
                </span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-donker/40">
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </Link>
            ))}
          </div>
        </section>

        {/* 3. Projecten */}
        <section className="card flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold">Projecten</h2>
            <div className="flex flex-wrap gap-1.5">
              {(["lopend", "gepland", "actief", "opgeleverd", "gearchiveerd", "alle"] as const).map((s) => (
                <Link
                  key={s}
                  href={statusLink(s)}
                  className={`min-h-[36px] rounded-full border px-3 py-1 text-xs font-semibold ${
                    statusFilter === s ? "border-donker bg-donker text-white" : "border-[#CFCCC5] bg-white text-donker"
                  }`}
                >
                  {s === "lopend" ? "Lopend" : s === "alle" ? "Alle" : STATUS_LABELS[s]}
                </Link>
              ))}
            </div>
          </div>

          {projectenGesorteerd.length === 0 && <p className="text-sm text-donker/60">Geen projecten met deze filter.</p>}

          {/* Tabel vanaf tablet-breedte */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E7E5E0] text-left text-xs font-semibold text-donker/60">
                  <th className="py-2"><Link href={sorteerLink("naam")}>Project</Link></th>
                  <th className="py-2"><Link href={sorteerLink("voortgang")}>Voortgang</Link></th>
                  <th className="py-2"><Link href={sorteerLink("verschil")}>Werkelijk/begroot</Link></th>
                  <th className="py-2"><Link href={sorteerLink("prognose")}>Prognose</Link></th>
                  <th className="py-2"><Link href={sorteerLink("meerwerk")}>Open meerwerk</Link></th>
                  <th className="py-2"><Link href={sorteerLink("inkoop")}>Inkoop</Link></th>
                  <th className="py-2"><Link href={sorteerLink("laatste")}>Laatste werkbon</Link></th>
                </tr>
              </thead>
              <tbody>
                {projectenGesorteerd.map((p) => (
                  <tr key={p.id} className="border-b border-[#E7E5E0] last:border-0">
                    <td className="py-2">
                      <Link href={`/project/${p.id}/dashboard`} className="font-semibold hover:underline">
                        {p.naam}
                      </Link>
                      <div className="text-xs text-donker/60">{STATUS_LABELS[p.status]}</div>
                    </td>
                    <td className="py-2">
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-[#E7E5E0]">
                        <div className="h-2 rounded-full bg-donker" style={{ width: `${p.resultaat.voortgangPercentage ?? 0}%` }} />
                      </div>
                      <span className="text-xs text-donker/60">
                        {p.resultaat.voortgangPercentage != null ? `${fmt(p.resultaat.voortgangPercentage)}%` : "—"}
                      </span>
                    </td>
                    <td className={`py-2 ${p.resultaat.verschilTotNu < 0 ? "text-red-600" : ""}`}>
                      {fmt(p.resultaat.werkelijkeUren)} / {fmt(p.resultaat.begrootUren)} uur
                    </td>
                    <td className="py-2">{fmt(p.resultaat.prognoseUren)} uur</td>
                    <td className="py-2">{p.openMeerwerkAantal}</td>
                    <td className="py-2">{fmtEuro(p.inkoopTotaal)}</td>
                    <td className="py-2">{p.laatsteWerkbonDatum ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Kaarten op de telefoon */}
          <div className="flex flex-col gap-2 md:hidden">
            {projectenGesorteerd.map((p) => (
              <Link key={p.id} href={`/project/${p.id}/dashboard`} className="flex flex-col gap-1.5 rounded-xl border border-[#E7E5E0] p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{p.naam}</span>
                  <span className="text-xs text-donker/60">{STATUS_LABELS[p.status]}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#E7E5E0]">
                  <div className="h-2 rounded-full bg-donker" style={{ width: `${p.resultaat.voortgangPercentage ?? 0}%` }} />
                </div>
                <div className="flex flex-wrap justify-between gap-1 text-xs text-donker/70">
                  <span>{p.resultaat.voortgangPercentage != null ? `${fmt(p.resultaat.voortgangPercentage)}%` : "—"}</span>
                  <span className={p.resultaat.verschilTotNu < 0 ? "font-semibold text-red-600" : ""}>
                    {fmt(p.resultaat.werkelijkeUren)}/{fmt(p.resultaat.begrootUren)} uur
                  </span>
                  <span>Prognose {fmt(p.resultaat.prognoseUren)} uur</span>
                </div>
                <div className="flex flex-wrap justify-between gap-1 text-xs text-donker/70">
                  <span>{p.openMeerwerkAantal} open meerwerk</span>
                  <span>{fmtEuro(p.inkoopTotaal)} inkoop</span>
                  <span>Laatste: {p.laatsteWerkbonDatum ?? "—"}</span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* 4. Uren per week */}
        <section className="card flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">Uren per week</h2>
            <div className="flex items-center gap-2">
              <Link href={`/dashboard?week=${data.week.offset - 1}`} className="btn-secondary min-h-[36px] px-3 py-1 text-xs">
                Vorige
              </Link>
              <span className="text-xs font-semibold">{data.week.label}</span>
              <Link href={`/dashboard?week=${data.week.offset + 1}`} className="btn-secondary min-h-[36px] px-3 py-1 text-xs">
                Volgende
              </Link>
            </div>
          </div>
          <span className="text-sm font-semibold">Totaal: {fmt(data.week.totaalUren)} uur</span>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-1">
              <h3 className="text-xs font-semibold text-donker/60">PER MEDEWERKER</h3>
              {data.week.perMedewerker.length === 0 && <p className="text-sm text-donker/60">Geen uren geboekt deze week.</p>}
              {data.week.perMedewerker.map((m) => (
                <div key={m.medewerkerId} className="flex items-center justify-between text-sm">
                  <span>{m.naam}</span>
                  <span className="font-semibold">{fmt(m.uren)} uur</span>
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="text-xs font-semibold text-donker/60">PER PROJECT</h3>
              {data.week.perProject.length === 0 && <p className="text-sm text-donker/60">Geen uren geboekt deze week.</p>}
              {data.week.perProject.map((p) => (
                <div key={p.projectId} className="flex items-center justify-between text-sm">
                  <span>{p.projectNaam}</span>
                  <span className="font-semibold">{fmt(p.uren)} uur</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
