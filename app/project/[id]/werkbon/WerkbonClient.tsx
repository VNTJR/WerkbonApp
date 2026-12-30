"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { datumLabel } from "@/lib/datum";
import { verstuurWerkbon } from "@/lib/werkbon/actions";
import type { Dagdeel, FotoRow, WerkbonData } from "@/lib/werkbon/types";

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

  const arbeidsregels = useMemo(
    () =>
      data.groepen.flatMap((g) =>
        g.regels.filter((r) => r.arbeid).map((r) => ({ ...r, groepLabel: g.deelproject ?? g.fase ?? g.ruimte }))
      ),
    [data.groepen]
  );

  // Concept lokaal laden (overschrijft de server-stand als er een nieuwer
  // concept ligt, bv. na een crash of slecht bereik voor het versturen) --
  // als lazy init i.p.v. een effect, zodat er geen setState-na-mount-render
  // nodig is.
  const conceptInitieel = useMemo(() => laadConcept(data.project.id, data.datum), [data.project.id, data.datum]);

  const [aanwezigheid, setAanwezigheid] = useState<AanwezigheidState>(() => conceptInitieel?.aanwezigheid ?? aanwezigheidInitieel);
  const [voortgang, setVoortgang] = useState<VoortgangState>(() => conceptInitieel?.voortgang ?? standenInitieel);
  const [uren, setUren] = useState<UrenState>(() => conceptInitieel?.uren ?? urenInitieel);
  const [urenPersoon, setUrenPersoon] = useState<string | null>(null);
  const [opmerking, setOpmerking] = useState(() => conceptInitieel?.opmerking ?? data.bestaandeWerkbon?.opmerking ?? "");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [fotos, setFotos] = useState<FotoRow[]>(data.bestaandeWerkbon?.fotos ?? []);
  const [fotoUrls, setFotoUrls] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [versturen, setVersturen] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [verzonden, setVerzonden] = useState(false);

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

  function toggleAanwezig(medewerkerId: string) {
    setAanwezigheid((prev) => {
      const huidig = prev[medewerkerId];
      const volgende: Dagdeel | undefined = huidig === undefined ? "heel" : huidig === "heel" ? "half" : undefined;
      return { ...prev, [medewerkerId]: volgende };
    });
  }

  function zetPercentage(regelId: string, percentage: number) {
    setVoortgang((prev) => ({ ...prev, [regelId]: { percentage } }));
  }

  function zetAantal(regelId: string, aantal: number) {
    setVoortgang((prev) => ({ ...prev, [regelId]: { werkelijk_aantal: aantal } }));
  }

  function zetUren(medewerkerId: string, regelId: string, waarde: number) {
    setUren((prev) => ({ ...prev, [medewerkerId]: { ...prev[medewerkerId], [regelId]: waarde } }));
  }

  async function eenFotoToevoegen(bestand: File): Promise<string | null> {
    try {
      const pad = `${data.project.id}/${data.datum}/${Date.now()}-${Math.random().toString(36).slice(2)}-${bestand.name}`;
      const { error: uploadErr } = await supabase.storage.from("werkbon-fotos").upload(pad, bestand);
      if (uploadErr) throw uploadErr;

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

  async function versturenKlik() {
    if (versturen) return; // voorkomt een dubbele tik vlak na elkaar vóórdat de knop disabled is
    setVersturen(true);
    setFout(null);
    try {
      const aanwezigheidLijst = Object.entries(aanwezigheid)
        .filter((entry): entry is [string, Dagdeel] => entry[1] !== undefined)
        .map(([medewerker_id, dagdeel]) => ({ medewerker_id, dagdeel }));

      const gewijzigdeVoortgang = Object.entries(voortgang)
        .filter(([regelId, stand]) => {
          const was = standenInitieel[regelId];
          return stand.percentage !== was?.percentage || stand.werkelijk_aantal !== was?.werkelijk_aantal;
        })
        .map(([offerte_regel_id, stand]) => ({ offerte_regel_id, ...stand }));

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
        <span className="text-xs font-semibold tracking-wider text-white/70">
          WERKBON · {datumLabel(data.datum)}
        </span>
        <span className="text-xl font-bold">{data.project.naam}</span>
        {data.project.adres && <span className="text-sm text-white/70">{data.project.adres}</span>}
      </header>

      <main className="flex flex-col gap-4 p-4">
        <section className="card flex flex-col gap-3">
          <h2 className="text-base font-bold">Wie was er vandaag?</h2>
          <div className="flex flex-wrap gap-2">
            {data.medewerkers.map((m) => {
              const dagdeel = aanwezigheid[m.id];
              const actief = dagdeel !== undefined;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => toggleAanwezig(m.id)}
                  className={`min-h-[44px] rounded-full border border-donker px-4 text-sm font-semibold ${
                    actief ? "bg-donker text-white" : "bg-white text-donker"
                  }`}
                >
                  {m.naam}
                  {dagdeel === "half" ? " · ½ dag" : ""}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-donker/60">Tik: hele dag → halve dag → uit. Alleen aanwezigheid, geen uren.</p>
        </section>

        <section className="card flex flex-col gap-3">
          <h2 className="text-base font-bold">Voortgang per titelblok</h2>
          {data.groepen.map((groep) => {
            const isOpen = !!open[groep.id];
            const zichtbareRegels = groep.regels.filter((r) => r.arbeid);
            const gereed = zichtbareRegels.filter((r) => voortgang[r.id]?.percentage === 100).length;
            if (zichtbareRegels.length === 0) return null; // alleen materiaal/materieel in dit titelblok -- via dashboard/inkoop
            return (
              <div key={groep.id} className="flex flex-col gap-2 border-b border-[#E7E5E0] pb-3 last:border-0 last:pb-0">
                <button
                  type="button"
                  onClick={() => setOpen((p) => ({ ...p, [groep.id]: !isOpen }))}
                  className="flex items-center justify-between gap-2 text-left"
                >
                  <span className="text-sm font-semibold">{groep.deelproject ?? groep.fase ?? groep.ruimte}</span>
                  <span className="text-xs text-donker/60">
                    {gereed}/{zichtbareRegels.length} gereed
                  </span>
                </button>
                {isOpen && (
                  <div className="flex flex-col gap-4 pt-1">
                    {zichtbareRegels.map((regel) => (
                      <div key={regel.id} className="flex flex-col gap-2">
                        <span className="text-sm font-medium">{regel.omschrijving}</span>

                        {regel.regelsoort === "normaal" && (
                          <div className="flex gap-1">
                            {[0, 25, 50, 75, 100].map((v) => {
                              const actief = voortgang[regel.id]?.percentage === v;
                              return (
                                <button
                                  key={v}
                                  type="button"
                                  onClick={() => zetPercentage(regel.id, v)}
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
                              defaultValue={voortgang[regel.id]?.werkelijk_aantal ?? regel.begroot_aantal ?? undefined}
                              onChange={(e) => zetAantal(regel.id, parseFloat(e.target.value) || 0)}
                            />
                            <span className="text-sm text-donker/60">
                              {regel.eenheid ?? ""}
                              {regel.begroot_aantal != null ? ` (begroot: ${regel.begroot_aantal})` : ""}
                            </span>
                          </div>
                        )}

                        {regel.regelsoort === "stelpost" && (
                          <span className="w-fit rounded bg-[#FDEEE5] px-2 py-1 text-xs font-semibold text-[#9A3412]">
                            Via inkoop
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </section>

        <section className="card flex flex-col gap-3">
          <h2 className="text-base font-bold">Uren registratie</h2>
          <p className="text-xs text-donker/60">
            Daadwerkelijk gewerkte uren per persoon per offertepost, voor de nacalculatie. Los van de aanwezigheid hierboven.
          </p>
          <div className="flex flex-wrap gap-2">
            {data.medewerkers
              .filter((m) => aanwezigheid[m.id] !== undefined)
              .map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setUrenPersoon(m.id)}
                  className={`min-h-[44px] rounded-full border border-donker px-4 text-sm font-semibold ${
                    urenPersoon === m.id ? "bg-donker text-white" : "bg-white text-donker"
                  }`}
                >
                  {m.naam}
                </button>
              ))}
          </div>
          {data.medewerkers.every((m) => aanwezigheid[m.id] === undefined) && (
            <p className="text-sm text-donker/60">Vink hierboven eerst aan wie er vandaag was.</p>
          )}
          {urenPersoon && (
            <div className="flex flex-col gap-3 pt-1">
              {arbeidsregels.map((regel) => (
                <div key={regel.id} className="flex items-center justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">{regel.omschrijving}</span>
                    <span className="text-xs text-donker/60">{regel.groepLabel}</span>
                  </div>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    min="0"
                    className="input max-w-[90px] text-right"
                    placeholder="0"
                    defaultValue={uren[urenPersoon]?.[regel.id] ?? ""}
                    onChange={(e) => zetUren(urenPersoon, regel.id, parseFloat(e.target.value) || 0)}
                  />
                </div>
              ))}
            </div>
          )}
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
            <label className="flex aspect-square cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-[#9A968E]">
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                disabled={uploading}
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) fotosToevoegen(e.target.files);
                  e.target.value = "";
                }}
              />
              <span className="text-xs text-donker/60">{uploading ? "Bezig..." : "+ Foto"}</span>
            </label>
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

        <button type="button" disabled={versturen} onClick={versturenKlik} className="btn-primary min-h-[56px] w-full text-base">
          {versturen ? "Bezig..." : "Werkbon versturen"}
        </button>
      </main>
    </div>
  );
}
