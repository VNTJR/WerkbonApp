"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { datumLabel } from "@/lib/datum";
import { verstuurWerkbon } from "@/lib/werkbon/actions";
import { uploadFoto } from "@/lib/storage/uploadFoto";
import { FotoKnop } from "@/components/FotoKnop";
import type { Dagdeel, FotoRow, OfferteRegelRow, WerkbonData } from "@/lib/werkbon/types";

type AanwezigheidState = Record<string, Dagdeel | undefined>;
type VoortgangState = Record<string, { percentage?: number; werkelijk_aantal?: number }>;
/** medewerker_id -> offerte_regel_id -> uren */
type UrenState = Record<string, Record<string, number>>;

interface Draft {
  aanwezigheid: AanwezigheidState;
  voortgang: VoortgangState;
  uren: UrenState;
  opmerking: string;
}

const MAX_UREN_ZONDER_BEVESTIGING = 12;
const UREN_STAP = 0.25;

function draftKey(projectId: string, datum: string) {
  return `werkbon-draft-${projectId}-${datum}`;
}

function laadConcept(projectId: string, datum: string): Draft | null {
  if (typeof window === "undefined") return null; // server-render van deze client component
  try {
    const raw = localStorage.getItem(draftKey(projectId, datum));
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null; // concept onleesbaar -- server-stand blijft leidend
  }
}

/** Rondt af op een kwartier en voorkomt negatieve waarden. */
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

export function WerkbonClient({ data }: { data: WerkbonData }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const standenInitieel = useMemo<VoortgangState>(() => {
    const s: VoortgangState = {};
    for (const stand of data.standen) {
      s[stand.offerte_regel_id] = {
        percentage: stand.percentage ?? undefined,
        werkelijk_aantal: stand.werkelijk_aantal ?? undefined,
      };
    }
    return s;
  }, [data.standen]);

  const aanwezigheidInitieel = useMemo<AanwezigheidState>(() => {
    const a: AanwezigheidState = {};
    for (const row of data.bestaandeWerkbon?.aanwezigheid ?? []) a[row.medewerker_id] = row.dagdeel;
    return a;
  }, [data.bestaandeWerkbon]);

  const urenInitieel = useMemo<UrenState>(() => {
    const u: UrenState = {};
    for (const stand of data.uren) {
      if (!u[stand.medewerker_id]) u[stand.medewerker_id] = {};
      u[stand.medewerker_id][stand.offerte_regel_id] = stand.uren;
    }
    return u;
  }, [data.uren]);

  // Concept lokaal laden (overschrijft de server-stand als er een nieuwer
  // concept ligt, bv. na een crash of slecht bereik voor het versturen) --
  // als lazy init i.p.v. een effect, zodat er geen setState-na-mount-render
  // nodig is.
  const conceptInitieel = useMemo(() => laadConcept(data.project.id, data.datum), [data.project.id, data.datum]);

  const [aanwezigheid, setAanwezigheid] = useState<AanwezigheidState>(() => conceptInitieel?.aanwezigheid ?? aanwezigheidInitieel);
  const [voortgang, setVoortgang] = useState<VoortgangState>(() => conceptInitieel?.voortgang ?? standenInitieel);
  const [uren, setUren] = useState<UrenState>(() => conceptInitieel?.uren ?? urenInitieel);
  const [opmerking, setOpmerking] = useState(() => conceptInitieel?.opmerking ?? data.bestaandeWerkbon?.opmerking ?? "");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [urenSelectie, setUrenSelectie] = useState<Record<string, Set<string>>>({});
  const [fotos, setFotos] = useState<FotoRow[]>(data.bestaandeWerkbon?.fotos ?? []);
  const [fotoUrls, setFotoUrls] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [versturen, setVersturen] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [verzonden, setVerzonden] = useState(false);
  const [samenvattingTonen, setSamenvattingTonen] = useState(false);

  // Concept bij elke wijziging opslaan.
  useEffect(() => {
    if (verzonden) return;
    try {
      const draft: Draft = { aanwezigheid, voortgang, uren, opmerking };
      localStorage.setItem(draftKey(data.project.id, data.datum), JSON.stringify(draft));
    } catch {
      // localStorage niet beschikbaar (bv. privénavigatie) -- concept gaat dan verloren, niet blokkerend
    }
  }, [aanwezigheid, voortgang, uren, opmerking, data.project.id, data.datum, verzonden]);

  useEffect(() => {
    const nieuw = fotos.filter((f) => !(f.id in fotoUrls));
    if (nieuw.length === 0) return;
    (async () => {
      const paren = await Promise.all(
        nieuw.map(async (f) => {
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
  }, [fotos]);

  const aanwezigenIds = useMemo(() => Object.keys(aanwezigheid).filter((id) => aanwezigheid[id] !== undefined), [aanwezigheid]);
  const naamPerMedewerker = useMemo(() => new Map(data.medewerkers.map((m) => [m.id, m.naam])), [data.medewerkers]);

  function dagtotaal(medewerkerId: string, uitgezonderdRegelId?: string): number {
    const perRegel = uren[medewerkerId] ?? {};
    return Object.entries(perRegel).reduce((s, [regelId, waarde]) => (regelId === uitgezonderdRegelId ? s : s + (waarde || 0)), 0);
  }

  function wijzigDatum(nieuweDatum: string) {
    router.push(`/project/${data.project.id}/werkbon?datum=${nieuweDatum}`);
  }

  function zetAanwezig(medewerkerId: string, dagdeel: Dagdeel | undefined) {
    setAanwezigheid((prev) => ({ ...prev, [medewerkerId]: dagdeel }));
  }

  function zelfdeAlsVorigeKeer() {
    if (!data.vorigeWerkbon) return;
    const nieuweAanwezigheid: AanwezigheidState = {};
    for (const a of data.vorigeWerkbon.aanwezigheid) nieuweAanwezigheid[a.medewerker_id] = a.dagdeel;
    setAanwezigheid(nieuweAanwezigheid);

    const teOpenenGroepen = new Set(
      data.groepen.filter((g) => g.regels.some((r) => data.vorigeWerkbon!.geopendeRegelIds.includes(r.id))).map((g) => g.id)
    );
    setOpen((prev) => {
      const next = { ...prev };
      for (const groepId of teOpenenGroepen) next[groepId] = true;
      return next;
    });
  }

  function zetPercentage(regelId: string, percentage: number) {
    setVoortgang((prev) => ({ ...prev, [regelId]: { percentage } }));
  }

  function zetAantal(regelId: string, aantal: number) {
    setVoortgang((prev) => ({ ...prev, [regelId]: { werkelijk_aantal: aantal } }));
  }

  function toggleUrenSelectie(regelId: string, medewerkerId: string) {
    setUrenSelectie((prev) => {
      const huidig = new Set(prev[regelId] ?? aanwezigenVoorRegel(regelId));
      if (huidig.has(medewerkerId)) huidig.delete(medewerkerId);
      else huidig.add(medewerkerId);
      return { ...prev, [regelId]: huidig };
    });
  }

  function aanwezigenVoorRegel(regelId: string): Set<string> {
    // Standaard iedereen die vandaag aanwezig is geselecteerd -- meestal werkt
    // de hele ploeg samen aan dezelfde post, uitzonderingen vink je uit.
    return urenSelectie[regelId] ?? new Set(aanwezigenIds);
  }

  /** Past `nieuweWaarde(huidig)` toe op elke geselecteerde medewerker voor deze post, met een bevestiging boven de 12-uursgrens. */
  function pasUrenToe(regelId: string, nieuweWaarde: (huidig: number) => number) {
    const selectie = Array.from(aanwezigenVoorRegel(regelId));
    if (selectie.length === 0) return;

    const voorstel = selectie.map((medewerkerId) => {
      const huidig = uren[medewerkerId]?.[regelId] ?? 0;
      const nieuw = rondUrenAf(nieuweWaarde(huidig));
      const nieuwDagtotaal = dagtotaal(medewerkerId, regelId) + nieuw;
      return { medewerkerId, nieuw, nieuwDagtotaal };
    });

    const overDeGrens = voorstel.filter((v) => v.nieuwDagtotaal > MAX_UREN_ZONDER_BEVESTIGING);
    if (overDeGrens.length > 0) {
      const namen = overDeGrens.map((v) => `${naamPerMedewerker.get(v.medewerkerId) ?? "?"} (${fmtUren(v.nieuwDagtotaal)} uur)`).join(", ");
      if (!window.confirm(`${namen} komt boven de 12 uur vandaag uit. Toch doorgaan?`)) return;
    }

    setUren((prev) => {
      const next = { ...prev };
      for (const v of voorstel) next[v.medewerkerId] = { ...next[v.medewerkerId], [regelId]: v.nieuw };
      return next;
    });
  }

  function wisUren(regelId: string) {
    pasUrenToe(regelId, () => 0);
  }

  async function eenFotoToevoegen(bestand: File): Promise<string | null> {
    try {
      const pad = await uploadFoto(supabase, bestand, `${data.project.id}/${data.datum}`);

      // Werkbon moet bestaan voordat een foto eraan gekoppeld kan worden --
      // zo nodig eerst (leeg) aanmaken; versturen werkt dit later verder bij.
      const { data: werkbon, error: werkbonErr } = await supabase
        .from("werkbonnen")
        .upsert({ project_id: data.project.id, datum: data.datum }, { onConflict: "project_id,datum" })
        .select("id")
        .single();
      if (werkbonErr || !werkbon) throw werkbonErr ?? new Error("Werkbon aanmaken mislukt");

      const { data: foto, error: fotoErr } = await supabase
        .from("fotos")
        .insert({ project_id: data.project.id, werkbon_id: werkbon.id, opslagpad: pad })
        .select("id, opslagpad")
        .single();
      if (fotoErr || !foto) throw fotoErr ?? new Error("Foto registreren mislukt");

      setFotos((prev) => [...prev, foto]);
      return null;
    } catch (err) {
      return `${bestand.name}: ${err instanceof Error ? err.message : "onbekende fout"}`;
    }
  }

  async function fotosToevoegen(bestanden: FileList) {
    setUploading(true);
    setFout(null);
    // Na elkaar i.p.v. gelijktijdig -- bulk-selectie vanaf de telefoon kan
    // tientallen foto's zijn, allemaal tegelijk uploaden is zwaar voor een
    // mobiele verbinding.
    const fouten: string[] = [];
    for (const bestand of Array.from(bestanden)) {
      const fout = await eenFotoToevoegen(bestand);
      if (fout) fouten.push(fout);
    }
    if (fouten.length > 0) setFout(`${fouten.length} foto('s) mislukt: ${fouten.join("; ")}`);
    setUploading(false);
  }

  const gewijzigdeVoortgangLijst = useMemo(() => {
    const omschrijvingPerRegel = new Map(data.groepen.flatMap((g) => g.regels.map((r) => [r.id, r.omschrijving])));
    return Object.entries(voortgang)
      .filter(([regelId, stand]) => {
        const was = standenInitieel[regelId];
        return stand.percentage !== was?.percentage || stand.werkelijk_aantal !== was?.werkelijk_aantal;
      })
      .map(([regelId, stand]) => ({
        offerte_regel_id: regelId,
        omschrijving: omschrijvingPerRegel.get(regelId) ?? "?",
        ...stand,
      }));
  }, [voortgang, standenInitieel, data.groepen]);

  const aanwezigenZonderUren = aanwezigenIds.filter((id) => dagtotaal(id) === 0);

  async function versturenKlik() {
    if (versturen) return; // voorkomt een dubbele tik vlak na elkaar vóórdat de knop disabled is
    setVersturen(true);
    setFout(null);
    try {
      const aanwezigheidLijst = Object.entries(aanwezigheid)
        .filter((entry): entry is [string, Dagdeel] => entry[1] !== undefined)
        .map(([medewerker_id, dagdeel]) => ({ medewerker_id, dagdeel }));

      const gewijzigdeVoortgang = gewijzigdeVoortgangLijst.map(({ offerte_regel_id, percentage, werkelijk_aantal }) => ({
        offerte_regel_id,
        percentage,
        werkelijk_aantal,
      }));

      const gewijzigdeUren = Object.entries(uren).flatMap(([medewerker_id, perRegel]) =>
        Object.entries(perRegel)
          .filter(([regelId, waarde]) => urenInitieel[medewerker_id]?.[regelId] !== waarde)
          .map(([offerte_regel_id, waarde]) => ({ medewerker_id, offerte_regel_id, uren: waarde }))
      );

      await verstuurWerkbon({
        projectId: data.project.id,
        datum: data.datum,
        aanwezigheid: aanwezigheidLijst,
        gewijzigdeVoortgang,
        gewijzigdeUren,
        opmerking,
      });

      localStorage.removeItem(draftKey(data.project.id, data.datum));
      setVerzonden(true);
      router.refresh();
    } catch (err) {
      setFout(err instanceof Error ? err.message : "Versturen mislukt, probeer het nog eens.");
    } finally {
      setVersturen(false);
    }
  }

  if (verzonden) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-lg font-bold">Werkbon verstuurd</p>
        <p className="text-sm text-donker/60">De voortgang van vandaag is opgeslagen.</p>
        <button className="btn-secondary mt-4" onClick={() => router.push("/projecten")}>
          Terug naar projecten
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-6">
      <header className="flex flex-col gap-1.5 bg-donker px-5 pb-5 pt-6 text-white">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => router.push("/projecten")} className="flex items-center gap-1 text-sm font-semibold text-white/70">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
            Terug naar projecten
          </button>
          <button type="button" onClick={() => router.push(`/project/${data.project.id}/dashboard`)} className="text-sm font-semibold text-white/70 underline">
            Dashboard
          </button>
        </div>
        <span className="text-xl font-bold">{data.project.naam}</span>
        {data.project.adres && <span className="text-sm text-white/70">{data.project.adres}</span>}
        <div className="mt-1 flex items-center gap-2">
          <input
            type="date"
            value={data.datum}
            min={data.minDatum}
            max={data.maxDatum}
            onChange={(e) => e.target.value && wijzigDatum(e.target.value)}
            className="rounded-lg border border-white/30 bg-white/10 px-2 py-1.5 text-sm text-white"
          />
          <span className="text-xs font-semibold tracking-wider text-white/70">{datumLabel(data.datum)}</span>
        </div>
      </header>

      <main className="flex flex-col gap-4 p-4">
        {data.bestaandeWerkbon && (
          <div className="rounded-xl border border-[#CFCCC5] bg-white px-3 py-2 text-xs text-donker/70">
            Er is al een werkbon voor deze datum -- je wijzigingen worden hieraan toegevoegd.
          </div>
        )}

        {samenvattingTonen ? (
          <Samenvatting
            aanwezigheid={aanwezigheid}
            naamPerMedewerker={naamPerMedewerker}
            dagtotaal={dagtotaal}
            gewijzigdeVoortgang={gewijzigdeVoortgangLijst}
            aantalFotos={fotos.length}
            aanwezigenZonderUren={aanwezigenZonderUren.map((id) => naamPerMedewerker.get(id) ?? "?")}
            fout={fout}
            versturen={versturen}
            onTerug={() => setSamenvattingTonen(false)}
            onVersturen={versturenKlik}
          />
        ) : (
          <>
            <section className="card flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold">Wie was er vandaag?</h2>
                {data.vorigeWerkbon && (
                  <button type="button" onClick={zelfdeAlsVorigeKeer} className="text-xs font-semibold text-accent underline">
                    Zelfde als vorige keer ({datumLabel(data.vorigeWerkbon.datum)})
                  </button>
                )}
              </div>
              <div className="flex flex-col gap-2">
                {data.medewerkers.map((m) => {
                  const dagdeel = aanwezigheid[m.id];
                  return (
                    <div key={m.id} className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">{m.naam}</span>
                      <div className="flex gap-1">
                        {([
                          ["heel", "Hele dag"],
                          ["half", "Halve dag"],
                          [undefined, "Niet aanwezig"],
                        ] as const).map(([waarde, label]) => (
                          <button
                            key={label}
                            type="button"
                            onClick={() => zetAanwezig(m.id, waarde)}
                            className={`min-h-[44px] rounded-lg border border-[#CFCCC5] px-2 text-xs font-semibold ${
                              dagdeel === waarde ? "bg-donker text-white" : "bg-white text-donker"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="card flex flex-col gap-3">
              <h2 className="text-base font-bold">Dagtotaal per persoon</h2>
              {aanwezigenIds.length === 0 && <p className="text-sm text-donker/60">Vink hierboven eerst aan wie er is.</p>}
              {aanwezigenIds.map((id) => (
                <div key={id} className="flex items-center justify-between text-sm">
                  <span>{naamPerMedewerker.get(id) ?? "?"}</span>
                  <span className={`font-semibold ${dagtotaal(id) > MAX_UREN_ZONDER_BEVESTIGING ? "text-amber-700" : ""}`}>
                    {fmtUren(dagtotaal(id))} uur
                  </span>
                </div>
              ))}
            </section>

            <section className="card flex flex-col gap-4">
              <h2 className="text-base font-bold">Voortgang en uren per titelblok</h2>
              {data.groepen.map((groep) => {
                const isOpen = !!open[groep.id];
                const zichtbareRegels = groep.regels.filter((r) => r.arbeid);
                const gereed = zichtbareRegels.filter((r) => voortgang[r.id]?.percentage === 100).length;
                if (zichtbareRegels.length === 0) return null; // alleen materiaal/materieel in dit titelblok -- via dashboard/inkoop
                return (
                  <div key={groep.id} className="flex flex-col gap-3 border-b border-[#E7E5E0] pb-3 last:border-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => setOpen((p) => ({ ...p, [groep.id]: !isOpen }))}
                      className="flex items-center justify-between gap-2 text-left"
                    >
                      <span className="text-sm font-semibold">{groep.deelproject ?? groep.fase ?? groep.ruimte}</span>
                      <span className="text-xs text-donker/60">{gereed}/{zichtbareRegels.length} gereed</span>
                    </button>
                    {isOpen && (
                      <div className="flex flex-col gap-5 pt-1">
                        {zichtbareRegels.map((regel) => (
                          <PostRegel
                            key={regel.id}
                            regel={regel}
                            voortgang={voortgang[regel.id]}
                            onZetPercentage={(p) => zetPercentage(regel.id, p)}
                            onZetAantal={(a) => zetAantal(regel.id, a)}
                            aanwezigenIds={aanwezigenIds}
                            naamPerMedewerker={naamPerMedewerker}
                            geselecteerd={aanwezigenVoorRegel(regel.id)}
                            onToggleSelectie={(mId) => toggleUrenSelectie(regel.id, mId)}
                            urenPerPersoon={(mId) => uren[mId]?.[regel.id] ?? 0}
                            totaalWerkelijk={aanwezigenIds.reduce((s, mId) => s + (uren[mId]?.[regel.id] ?? 0), 0)}
                            onPasUrenToe={(f) => pasUrenToe(regel.id, f)}
                            onWisUren={() => wisUren(regel.id)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </section>

            <section className="card flex flex-col gap-3">
              <h2 className="text-base font-bold">Foto&apos;s</h2>
              <div className="grid grid-cols-3 gap-2">
                {fotos.map((f) =>
                  fotoUrls[f.id] ? (
                    // eslint-disable-next-line @next/next/no-img-element -- ondertekende Storage-URL, geen statische asset
                    <img key={f.id} src={fotoUrls[f.id]} alt="" className="aspect-square rounded-lg object-cover" />
                  ) : (
                    <div key={f.id} className="flex aspect-square items-center justify-center rounded-lg bg-[#E7E5E0] text-xs text-donker/60">
                      Foto
                    </div>
                  )
                )}
                <FotoKnop onBestanden={fotosToevoegen} bezig={uploading} />
              </div>
            </section>

            <section className="card flex flex-col gap-2">
              <label htmlFor="opmerking" className="text-base font-bold">
                Opmerking voor kantoor
              </label>
              <textarea
                id="opmerking"
                rows={3}
                className="input resize-none"
                placeholder="Bijv. levering kozijnen schuift naar donderdag"
                value={opmerking}
                onChange={(e) => setOpmerking(e.target.value)}
              />
            </section>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => router.push(`/project/${data.project.id}/meerwerk`)}
                className="btn min-h-[52px] border-[1.5px] border-accent bg-white text-sm font-bold text-[#9A3412]"
              >
                + Meer-/minderwerk
              </button>
              <button
                type="button"
                onClick={() => router.push(`/project/${data.project.id}/inkoop`)}
                className="btn min-h-[52px] border-[1.5px] border-donker bg-white text-sm font-bold text-donker"
              >
                + Inkoop
              </button>
            </div>

            {fout && <p className="text-sm text-red-600">{fout}</p>}

            <button type="button" onClick={() => setSamenvattingTonen(true)} className="btn-primary min-h-[56px] w-full text-base">
              Werkbon versturen
            </button>
          </>
        )}
      </main>
    </div>
  );
}

function fmtUren(n: number): string {
  return n.toLocaleString("nl-NL", { maximumFractionDigits: 2 });
}

function PostRegel({
  regel,
  voortgang,
  onZetPercentage,
  onZetAantal,
  aanwezigenIds,
  naamPerMedewerker,
  geselecteerd,
  onToggleSelectie,
  urenPerPersoon,
  totaalWerkelijk,
  onPasUrenToe,
  onWisUren,
}: {
  regel: OfferteRegelRow;
  voortgang: { percentage?: number; werkelijk_aantal?: number } | undefined;
  onZetPercentage: (p: number) => void;
  onZetAantal: (a: number) => void;
  aanwezigenIds: string[];
  naamPerMedewerker: Map<string, string>;
  geselecteerd: Set<string>;
  onToggleSelectie: (medewerkerId: string) => void;
  urenPerPersoon: (medewerkerId: string) => number;
  totaalWerkelijk: number;
  onPasUrenToe: (nieuweWaarde: (huidig: number) => number) => void;
  onWisUren: () => void;
}) {
  const [handmatig, setHandmatig] = useState("");
  const begroot = regel.begroot_aantal;
  const overBegroting = begroot != null && begroot > 0 && totaalWerkelijk > begroot;
  const nogTeGaan = begroot != null ? Math.max(0, begroot - totaalWerkelijk) : null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{regel.omschrijving}</span>
        {begroot != null && (
          <span className={`whitespace-nowrap text-xs font-semibold ${overBegroting ? "text-amber-700" : "text-donker/60"}`}>
            {overBegroting ? `${fmtUren(totaalWerkelijk - begroot)} uur over begroting` : `nog ${fmtUren(nogTeGaan ?? 0)} van ${fmtUren(begroot)} uur`}
          </span>
        )}
      </div>

      {regel.regelsoort === "normaal" && (
        <div className="flex gap-1">
          {[0, 25, 50, 75, 100].map((v) => {
            const actief = voortgang?.percentage === v;
            return (
              <button
                key={v}
                type="button"
                onClick={() => onZetPercentage(v)}
                className={`min-h-[44px] flex-1 rounded-lg border border-[#CFCCC5] text-xs font-semibold ${
                  actief ? "bg-donker text-white" : "bg-white text-donker"
                }`}
              >
                {v === 100 ? "Gereed" : `${v}%`}
              </button>
            );
          })}
        </div>
      )}

      {regel.regelsoort === "verrekenpost" && (
        <div className="flex items-center gap-2">
          <input
            type="number"
            inputMode="decimal"
            className="input max-w-[120px]"
            placeholder={regel.begroot_aantal != null ? String(regel.begroot_aantal) : "0"}
            defaultValue={voortgang?.werkelijk_aantal ?? regel.begroot_aantal ?? undefined}
            onChange={(e) => onZetAantal(parseFloat(e.target.value) || 0)}
          />
          <span className="text-sm text-donker/60">
            {regel.eenheid ?? ""}
            {regel.begroot_aantal != null ? ` (begroot: ${regel.begroot_aantal})` : ""}
          </span>
        </div>
      )}

      {regel.regelsoort === "stelpost" && (
        <span className="w-fit rounded bg-[#FDEEE5] px-2 py-1 text-xs font-semibold text-[#9A3412]">Via inkoop</span>
      )}

      {aanwezigenIds.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl bg-achtergrond p-2">
          <div className="flex flex-wrap gap-2">
            {aanwezigenIds.map((id) => (
              <label key={id} className="flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#CFCCC5] bg-white px-2 text-xs">
                <input type="checkbox" checked={geselecteerd.has(id)} onChange={() => onToggleSelectie(id)} className="h-4 w-4" />
                {naamPerMedewerker.get(id) ?? "?"} ({fmtUren(urenPerPersoon(id))})
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {[0.5, 1, 4, 8].map((stap) => (
              <button
                key={stap}
                type="button"
                onClick={() => onPasUrenToe((huidig) => huidig + stap)}
                className="min-h-[36px] rounded-lg border border-[#CFCCC5] bg-white px-2 text-xs font-semibold text-donker"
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
                if (waarde != null) onPasUrenToe(() => waarde);
                setHandmatig("");
              }}
              className="input min-h-[36px] w-20 px-2 py-1 text-xs"
            />
            <button type="button" onClick={onWisUren} className="min-h-[36px] rounded-lg border border-[#CFCCC5] bg-white px-2 text-xs font-semibold text-donker/70">
              Wis
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Samenvatting({
  aanwezigheid,
  naamPerMedewerker,
  dagtotaal,
  gewijzigdeVoortgang,
  aantalFotos,
  aanwezigenZonderUren,
  fout,
  versturen,
  onTerug,
  onVersturen,
}: {
  aanwezigheid: AanwezigheidState;
  naamPerMedewerker: Map<string, string>;
  dagtotaal: (medewerkerId: string) => number;
  gewijzigdeVoortgang: { omschrijving: string; percentage?: number; werkelijk_aantal?: number }[];
  aantalFotos: number;
  aanwezigenZonderUren: string[];
  fout: string | null;
  versturen: boolean;
  onTerug: () => void;
  onVersturen: () => void;
}) {
  const aanwezigenIds = Object.keys(aanwezigheid).filter((id) => aanwezigheid[id] !== undefined);

  return (
    <section className="card flex flex-col gap-4">
      <h2 className="text-base font-bold">Samenvatting</h2>

      <div className="flex flex-col gap-1">
        <h3 className="text-xs font-semibold text-donker/60">AANWEZIGEN</h3>
        {aanwezigenIds.length === 0 && <p className="text-sm text-donker/60">Niemand aangevinkt.</p>}
        {aanwezigenIds.map((id) => (
          <div key={id} className="flex items-center justify-between text-sm">
            <span>
              {naamPerMedewerker.get(id) ?? "?"} {aanwezigheid[id] === "half" ? "(½ dag)" : ""}
            </span>
            <span className="font-semibold">{fmtUren(dagtotaal(id))} uur</span>
          </div>
        ))}
      </div>

      {aanwezigenZonderUren.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-2 text-xs font-medium text-amber-800">
          Geen uren geboekt voor: {aanwezigenZonderUren.join(", ")}. Versturen mag wel.
        </div>
      )}

      <div className="flex flex-col gap-1">
        <h3 className="text-xs font-semibold text-donker/60">GEWIJZIGDE VOORTGANG</h3>
        {gewijzigdeVoortgang.length === 0 && <p className="text-sm text-donker/60">Geen wijzigingen.</p>}
        {gewijzigdeVoortgang.map((v, i) => (
          <div key={i} className="flex items-center justify-between text-sm">
            <span className="truncate">{v.omschrijving}</span>
            <span className="font-semibold">{v.percentage != null ? `${v.percentage}%` : v.werkelijk_aantal}</span>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between text-sm">
        <span className="text-xs font-semibold text-donker/60">FOTO&apos;S</span>
        <span className="font-semibold">{aantalFotos}</span>
      </div>

      {fout && <p className="text-sm text-red-600">{fout}</p>}

      <div className="flex gap-2">
        <button type="button" onClick={onTerug} className="btn-secondary flex-1">
          Terug
        </button>
        <button type="button" disabled={versturen} onClick={onVersturen} className="btn-primary flex-1">
          {versturen ? "Bezig..." : "Bevestig en verstuur"}
        </button>
      </div>
    </section>
  );
}
