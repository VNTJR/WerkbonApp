"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { zetStatus, haalStatusHistorie, vulInkoopAan } from "@/lib/kantoor/actions";
import { EINDSTATUS } from "@/lib/kantoor/types";
import type { InboxData, InboxItem, InboxSoort, StatusHistorieRow } from "@/lib/kantoor/types";

const SOORT_LABELS: Record<InboxSoort, string> = {
  werkbon: "Werkbon",
  meerwerk: "Meerwerk",
  minderwerk: "Minderwerk",
  blokkade: "Blokkade",
  inkoop: "Inkoop",
};

const STATUS_LABELS: Record<string, string> = {
  gemeld: "Gemeld",
  wacht_op_prijs: "Wacht op prijs",
  offerte_verstuurd: "Offerte verstuurd",
  akkoord_klant: "Akkoord klant",
  in_begroting: "In begroting",
  gefactureerd: "Gefactureerd",
  akkoord_ter_plekke: "Akkoord ter plekke",
  vervallen: "Vervallen",
  open: "Open",
  opgelost: "Opgelost",
  geregistreerd: "Geregistreerd",
  factuur_gematcht: "Factuur gematcht",
  goedgekeurd: "Goedgekeurd",
  betaald: "Betaald",
  nieuw: "Nieuw",
  verwerkt: "Verwerkt",
};

const VOLGENDE: Record<string, { label: string; naar: string }> = {
  "meerwerk:gemeld": { label: "Prijs doorgegeven", naar: "wacht_op_prijs" },
  "meerwerk:wacht_op_prijs": { label: "Offerte verstuurd", naar: "offerte_verstuurd" },
  "meerwerk:offerte_verstuurd": { label: "Akkoord klant vastleggen", naar: "akkoord_klant" },
  "meerwerk:akkoord_klant": { label: "In begroting verwerken", naar: "in_begroting" },
  "meerwerk:in_begroting": { label: "Markeer als gefactureerd", naar: "gefactureerd" },
  "meerwerk:akkoord_ter_plekke": { label: "Markeer als gefactureerd", naar: "gefactureerd" },
  "minderwerk:gemeld": { label: "Prijs doorgegeven", naar: "wacht_op_prijs" },
  "minderwerk:wacht_op_prijs": { label: "Offerte verstuurd", naar: "offerte_verstuurd" },
  "minderwerk:offerte_verstuurd": { label: "Akkoord klant vastleggen", naar: "akkoord_klant" },
  "minderwerk:akkoord_klant": { label: "In begroting verwerken", naar: "in_begroting" },
  "minderwerk:in_begroting": { label: "Markeer als gefactureerd", naar: "gefactureerd" },
  "minderwerk:akkoord_ter_plekke": { label: "Markeer als gefactureerd", naar: "gefactureerd" },
  "blokkade:open": { label: "Markeer als opgelost", naar: "opgelost" },
  "inkoop:geregistreerd": { label: "Factuur matchen", naar: "factuur_gematcht" },
  "inkoop:factuur_gematcht": { label: "Goedkeuren", naar: "goedgekeurd" },
  "inkoop:goedgekeurd": { label: "Markeer als betaald", naar: "betaald" },
  "werkbon:nieuw": { label: "Markeer als verwerkt", naar: "verwerkt" },
};

function entiteitVan(soort: InboxSoort): "melding" | "inkoop" | "werkbon" {
  if (soort === "inkoop") return "inkoop";
  if (soort === "werkbon") return "werkbon";
  return "melding";
}

function wanneerLabel(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("nl-NL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function KantoorClient({ data }: { data: InboxData }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [filterSoort, setFilterSoort] = useState<"alles" | InboxSoort>("alles");
  const [filterProject, setFilterProject] = useState<string>("");
  const [toonAfgehandeld, setToonAfgehandeld] = useState(false);
  const [items, setItems] = useState<InboxItem[]>(data.items);
  // null tot iemand iets aanklikt -- op de telefoon bepaalt dit of de lijst of
  // het detail getoond wordt (geen auto-selectie, zie render hieronder).
  const [geselecteerdId, setGeselecteerdId] = useState<string | null>(null);
  const [historie, setHistorie] = useState<StatusHistorieRow[]>([]);
  const [fotoUrls, setFotoUrls] = useState<Record<string, string>>({});
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  const gefilterd = useMemo(
    () =>
      items.filter(
        (i) =>
          (filterSoort === "alles" || i.soort === filterSoort) &&
          (!filterProject || i.projectId === filterProject) &&
          (toonAfgehandeld || i.status !== EINDSTATUS[i.soort])
      ),
    [items, filterSoort, filterProject, toonAfgehandeld]
  );

  const geselecteerd = gefilterd.find((i) => i.id === geselecteerdId) ?? null;

  useEffect(() => {
    if (!geselecteerd) return;
    haalStatusHistorie(entiteitVan(geselecteerd.soort), geselecteerd.id).then(setHistorie);

    const nieuwe = geselecteerd.fotos.filter((f) => !(f.id in fotoUrls));
    if (nieuwe.length === 0) return;
    (async () => {
      const paren = await Promise.all(
        nieuwe.map(async (f) => {
          const { data: signed } = await supabase.storage.from("werkbon-fotos").createSignedUrl(f.opslagpad, 3600);
          return [f.id, signed?.signedUrl] as const;
        })
      );
      setFotoUrls((prev) => {
        const next = { ...prev };
        for (const [id, url] of paren) if (url) next[id] = url;
        return next;
      });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geselecteerd?.id]);

  async function actieKlik(naarStatus: string) {
    if (!geselecteerd) return;
    setBezig(true);
    setFout(null);
    try {
      await zetStatus(entiteitVan(geselecteerd.soort), geselecteerd.id, naarStatus);
      setItems((prev) => prev.map((i) => (i.id === geselecteerd.id ? { ...i, status: naarStatus } : i)));
      const h = await haalStatusHistorie(entiteitVan(geselecteerd.soort), geselecteerd.id);
      setHistorie(h);
      router.refresh();
    } catch (err) {
      setFout(err instanceof Error ? err.message : "Status bijwerken mislukt");
    } finally {
      setBezig(false);
    }
  }

  const volgende = geselecteerd ? VOLGENDE[`${geselecteerd.soort}:${geselecteerd.status}`] : undefined;
  const eindstatus = geselecteerd ? EINDSTATUS[geselecteerd.soort] : undefined;
  const toontMarkeerVerwerkt = geselecteerd && eindstatus && geselecteerd.status !== eindstatus && volgende?.naar !== eindstatus;

  return (
    <div className="min-h-screen">
      <header className="flex flex-col gap-1.5 bg-donker px-6 py-5 text-white">
        <button type="button" onClick={() => router.push("/projecten")} className="flex items-center gap-1 self-start text-sm font-semibold text-white/70">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Terug naar projecten
        </button>
        <h1 className="text-xl font-bold">Inbox</h1>
        <p className="text-sm text-white/60">Alles wat uit het veld binnenkomt.</p>
      </header>

      <main className="flex w-full flex-col gap-4 p-4">
        <div className={`flex flex-col gap-3 ${geselecteerd ? "hidden lg:flex" : "flex"}`}>
          <div className="flex flex-wrap items-center gap-1.5">
            {(["alles", "werkbon", "meerwerk", "minderwerk", "blokkade", "inkoop"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setFilterSoort(s)}
                className={`min-h-[44px] rounded-full border px-3 text-xs font-semibold ${
                  filterSoort === s ? "border-donker bg-donker text-white" : "border-[#CFCCC5] bg-white text-donker"
                }`}
              >
                {s === "alles" ? "Alles" : SOORT_LABELS[s]} · {s === "alles" ? items.length : items.filter((i) => i.soort === s).length}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <select className="input min-h-[44px] max-w-[220px] py-2 text-sm" value={filterProject} onChange={(e) => setFilterProject(e.target.value)}>
              <option value="">Alle projecten</option>
              {data.projecten.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.naam}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setToonAfgehandeld((v) => !v)}
              className={`min-h-[44px] rounded-full border px-3 text-xs font-semibold ${
                toonAfgehandeld ? "border-donker bg-donker text-white" : "border-[#CFCCC5] bg-white text-donker"
              }`}
            >
              {toonAfgehandeld ? "Toont ook afgehandeld" : "Alleen onafgehandeld"}
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          <section className={`card flex-[2] overflow-hidden !p-0 ${geselecteerd ? "hidden lg:block" : "block"}`}>
            <div className="grid grid-cols-[110px_minmax(0,1fr)_130px] gap-3 border-b border-[#ECEAE5] px-4 py-2 text-xs font-semibold text-donker/60">
              <span>SOORT</span>
              <span>MELDING</span>
              <span>STATUS</span>
            </div>
            {gefilterd.length === 0 && <p className="p-4 text-sm text-donker/60">Niets gevonden met dit filter.</p>}
            {gefilterd.map((i) => (
              <button
                key={i.id}
                type="button"
                onClick={() => setGeselecteerdId(i.id)}
                className={`grid w-full grid-cols-[110px_minmax(0,1fr)_130px] items-center gap-3 border-b border-[#ECEAE5] px-4 py-3 text-left ${
                  geselecteerd?.id === i.id ? "bg-[#F7F1EC]" : "bg-white"
                }`}
              >
                <span className="w-fit rounded bg-[#ECEAE5] px-2 py-0.5 text-xs font-bold">{SOORT_LABELS[i.soort]}</span>
                <span className="min-w-0 flex-col">
                  <span className="block truncate text-sm font-semibold">{i.titel}</span>
                  <span className="block truncate text-xs text-donker/60">
                    {i.projectNaam} · {i.door} · {wanneerLabel(i.wanneer)}
                  </span>
                </span>
                <span className="truncate text-xs font-semibold">{i.labelOverride ?? STATUS_LABELS[i.status] ?? i.status}</span>
              </button>
            ))}
          </section>

          <aside className={`card flex-1 flex-col gap-4 ${geselecteerd ? "flex" : "hidden lg:flex"}`}>
            {!geselecteerd ? (
              <p className="text-sm text-donker/60">Selecteer links een melding.</p>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setGeselecteerdId(null)}
                  className="flex items-center gap-1 self-start text-sm font-semibold text-donker/70 lg:hidden"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                  Terug naar lijst
                </button>
                <div className="flex flex-col gap-1">
                  <span className="w-fit rounded bg-[#ECEAE5] px-2 py-0.5 text-xs font-bold">{SOORT_LABELS[geselecteerd.soort]}</span>
                  <h2 className="text-lg font-bold">{geselecteerd.titel}</h2>
                  <span className="text-sm text-donker/60">
                    {geselecteerd.projectNaam} · gemeld door {geselecteerd.door}, {wanneerLabel(geselecteerd.wanneer)}
                  </span>
                </div>

                {geselecteerd.fotos.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {geselecteerd.fotos.map((f) =>
                      fotoUrls[f.id] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={f.id} src={fotoUrls[f.id]} alt="" className="aspect-[4/3] rounded-lg object-cover" />
                      ) : (
                        <div key={f.id} className="flex aspect-[4/3] items-center justify-center rounded-lg bg-[#E7E5E0] text-xs text-donker/60">
                          Foto
                        </div>
                      )
                    )}
                  </div>
                )}

                <dl className="grid grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
                  {geselecteerd.velden.map((v) => (
                    <div key={v.label} className="contents">
                      <dt className="text-donker/60">{v.label}</dt>
                      <dd className="whitespace-pre-line font-semibold">{v.waarde}</dd>
                    </div>
                  ))}
                </dl>

                {geselecteerd.inkoopAanvullen && (
                  <AanvullenForm
                    // key: op een ander item een eigen, verse formulierstand i.p.v.
                    // een effect dat de stand bij wisseling handmatig terugzet.
                    key={geselecteerd.id}
                    inkoopId={geselecteerd.id}
                    aanvullen={geselecteerd.inkoopAanvullen}
                    leveranciers={data.leveranciers}
                    onOpgeslagen={() => router.refresh()}
                  />
                )}

                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold text-donker/60">VERLOOP</span>
                  <ol className="flex flex-col gap-1.5">
                    {historie.length === 0 && <li className="text-sm text-donker/60">Nog geen statuswijzigingen.</li>}
                    {historie.map((h, idx) => (
                      <li key={idx} className="flex items-center gap-2 text-sm">
                        <span className="h-2.5 w-2.5 rounded-full bg-donker" />
                        {STATUS_LABELS[h.naar] ?? h.naar}
                        <span className="text-xs text-donker/50">
                          · {h.door_naam ?? "?"}, {wanneerLabel(h.op)}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>

                {fout && <p className="text-sm text-red-600">{fout}</p>}

                <div className="flex flex-wrap gap-2">
                  {volgende && (
                    <button type="button" disabled={bezig} onClick={() => actieKlik(volgende.naar)} className="btn-primary flex-1 text-sm">
                      {bezig ? "Bezig..." : volgende.label}
                    </button>
                  )}
                  {toontMarkeerVerwerkt && (
                    <button type="button" disabled={bezig} onClick={() => actieKlik(eindstatus!)} className="btn-secondary text-sm">
                      Markeer als verwerkt
                    </button>
                  )}
                  {!volgende && !toontMarkeerVerwerkt && <p className="text-sm text-donker/60">Deze melding is afgehandeld.</p>}
                </div>
              </>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}

function AanvullenForm({
  inkoopId,
  aanvullen,
  leveranciers,
  onOpgeslagen,
}: {
  inkoopId: string;
  aanvullen: { leverancierId: string | null; bedragExcl: number | null };
  leveranciers: { id: string; naam: string }[];
  onOpgeslagen: () => void;
}) {
  const [leverancierId, setLeverancierId] = useState(aanvullen.leverancierId ?? "");
  const [bedrag, setBedrag] = useState(aanvullen.bedragExcl != null ? String(aanvullen.bedragExcl).replace(".", ",") : "");
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  async function opslaan() {
    setBezig(true);
    setFout(null);
    try {
      const bedragGetal = bedrag.trim() ? parseFloat(bedrag.replace(",", ".")) : null;
      await vulInkoopAan(inkoopId, leverancierId || null, bedragGetal);
      onOpgeslagen();
    } catch (err) {
      setFout(err instanceof Error ? err.message : "Aanvullen mislukt");
    } finally {
      setBezig(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
      <span className="text-xs font-semibold text-amber-800">AANVULLEN</span>
      <div className="flex gap-2">
        <select className="input" value={leverancierId} onChange={(e) => setLeverancierId(e.target.value)}>
          <option value="">Geen / onbekend</option>
          {leveranciers.map((l) => (
            <option key={l.id} value={l.id}>
              {l.naam}
            </option>
          ))}
        </select>
        <input className="input" inputMode="decimal" placeholder="Bedrag excl. btw" value={bedrag} onChange={(e) => setBedrag(e.target.value)} />
      </div>
      {fout && <p className="text-sm text-red-600">{fout}</p>}
      <button type="button" disabled={bezig} onClick={opslaan} className="btn-primary text-sm">
        {bezig ? "Bezig..." : "Opslaan"}
      </button>
    </div>
  );
}
