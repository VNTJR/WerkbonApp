"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { vandaagNL } from "@/lib/datum";
import { maakMelding, meldBlokkade, koppelFotoAanMelding } from "@/lib/meldingen/actions";
import { uploadFoto as uploadFotoNaarStorage } from "@/lib/storage/uploadFoto";
import { FotoKnop } from "@/components/FotoKnop";
import HandtekeningPad from "@/components/HandtekeningPad";

const EENHEID_KEUZES = ["uur", "m²", "m¹", "stuk", "anders"] as const;
type EenheidKeuze = (typeof EENHEID_KEUZES)[number];
import type { Afrekening, MeldingenData, MeldingStatus, Oorzaak, OpdrachtDoor } from "@/lib/meldingen/types";

const STATUS_LABELS: Record<MeldingStatus, string> = {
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
};

const OORZAAK_LABELS: Record<Oorzaak, string> = {
  leverancier: "Leverancier",
  onderaannemer: "Onderaannemer",
  klant: "Klant",
  anders: "Anders",
};

type Modus = "melding" | "blokkade";

export function MeerwerkClient({ data }: { data: MeldingenData }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const datum = useMemo(() => vandaagNL(), []);

  const [modus, setModus] = useState<Modus>("melding");

  // -- meer/minderwerk formulier --
  const [soort, setSoort] = useState<"meerwerk" | "minderwerk">("meerwerk");
  const [offerteGroepId, setOfferteGroepId] = useState<string>(""); // '' = buiten offerte
  const [omschrijving, setOmschrijving] = useState("");
  const [hoeveelheid, setHoeveelheid] = useState("");
  const [eenheidKeuze, setEenheidKeuze] = useState<EenheidKeuze | "">("");
  const [eenheidAnders, setEenheidAnders] = useState("");
  const [opdrachtDoor, setOpdrachtDoor] = useState<OpdrachtDoor | "">("");
  const [klantGeinformeerd, setKlantGeinformeerd] = useState(false);
  const [directeUitvoering, setDirecteUitvoering] = useState(false);
  const [afrekening, setAfrekening] = useState<Afrekening | "">("");
  const [handtekeningBlob, setHandtekeningBlob] = useState<Blob | null>(null);
  const [regieUren, setRegieUren] = useState<Record<string, number>>({});
  const [fotoFiles, setFotoFiles] = useState<File[]>([]);

  // -- blokkade formulier --
  const [blokkadeOorzaak, setBlokkadeOorzaak] = useState<Oorzaak | "">("");
  const [blokkadeGevolg, setBlokkadeGevolg] = useState("");

  const [versturen, setVersturen] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);

  function resetMeldingForm() {
    setSoort("meerwerk");
    setOfferteGroepId("");
    setOmschrijving("");
    setHoeveelheid("");
    setEenheidKeuze("");
    setEenheidAnders("");
    setOpdrachtDoor("");
    setKlantGeinformeerd(false);
    setDirecteUitvoering(false);
    setAfrekening("");
    setHandtekeningBlob(null);
    setRegieUren({});
    setFotoFiles([]);
  }

  async function versturenMelding() {
    setFout(null);
    if (!omschrijving.trim()) return setFout("Vul een omschrijving in.");
    if (!opdrachtDoor) return setFout("Geef aan wie opdracht gaf.");
    if (directeUitvoering && !afrekening) return setFout("Kies vaste prijs of regie.");
    if (directeUitvoering && !handtekeningBlob) return setFout("Laat de klant eerst tekenen.");

    setVersturen(true);
    try {
      let handtekeningPad: string | null = null;
      if (directeUitvoering && handtekeningBlob) {
        const pad = `${data.project.id}/handtekeningen/${Date.now()}.png`;
        const { error } = await supabase.storage.from("werkbon-fotos").upload(pad, handtekeningBlob);
        if (error) throw error;
        handtekeningPad = pad;
      }

      const regieUrenLijst = Object.entries(regieUren)
        .filter(([, uren]) => uren > 0)
        .map(([medewerker_id, uren]) => ({ medewerker_id, uren }));

      const { melding_id } = await maakMelding({
        projectId: data.project.id,
        soort,
        offerteGroepId: offerteGroepId || null,
        omschrijving: omschrijving.trim(),
        hoeveelheid: hoeveelheid ? parseFloat(hoeveelheid.replace(",", ".")) : null,
        eenheid: (eenheidKeuze === "anders" ? eenheidAnders.trim() : eenheidKeuze) || null,
        opdrachtDoor: opdrachtDoor as OpdrachtDoor,
        klantGeinformeerd,
        directeUitvoering,
        afrekening: directeUitvoering ? (afrekening as Afrekening) : null,
        handtekeningPad,
        regieUren: directeUitvoering && afrekening === "regie" ? regieUrenLijst : [],
        datum,
      });

      for (const bestand of fotoFiles) {
        const pad = await uploadFotoNaarStorage(supabase, bestand, `${data.project.id}/meldingen/${melding_id}`);
        await koppelFotoAanMelding(data.project.id, melding_id, pad);
      }

      setSucces(soort === "meerwerk" ? "Meerwerk gemeld." : "Minderwerk gemeld.");
      resetMeldingForm();
      router.refresh();
    } catch (err) {
      setFout(err instanceof Error ? err.message : "Melding opslaan mislukt, probeer het nog eens.");
    } finally {
      setVersturen(false);
    }
  }

  async function versturenBlokkade() {
    setFout(null);
    if (!blokkadeOorzaak) return setFout("Kies een oorzaak.");
    if (!blokkadeGevolg.trim()) return setFout("Beschrijf kort het gevolg.");

    setVersturen(true);
    try {
      await meldBlokkade({ projectId: data.project.id, oorzaak: blokkadeOorzaak, omschrijving: blokkadeGevolg.trim() });
      setSucces("Blokkade gemeld.");
      setBlokkadeOorzaak("");
      setBlokkadeGevolg("");
      router.refresh();
    } catch (err) {
      setFout(err instanceof Error ? err.message : "Blokkade melden mislukt, probeer het nog eens.");
    } finally {
      setVersturen(false);
    }
  }

  return (
    <div className="min-h-screen pb-6">
      <header className="flex flex-col gap-1.5 bg-donker px-5 pb-5 pt-6 text-white">
        <button
          type="button"
          onClick={() => router.push(`/project/${data.project.id}/werkbon`)}
          className="flex items-center gap-1 self-start text-sm font-semibold text-white/70"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Terug naar werkbon
        </button>
        <span className="text-xl font-bold">{data.project.naam}</span>
      </header>

      <main className="flex flex-col gap-4 p-4">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setModus("melding")}
            className={`btn flex-1 text-sm ${modus === "melding" ? "bg-donker text-white" : "bg-white text-donker border border-donker"}`}
          >
            Meer-/minderwerk
          </button>
          <button
            type="button"
            onClick={() => setModus("blokkade")}
            className={`btn flex-1 text-sm ${modus === "blokkade" ? "bg-donker text-white" : "bg-white text-donker border border-donker"}`}
          >
            Blokkade melden
          </button>
        </div>

        {succes && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">{succes}</p>}
        {fout && <p className="text-sm text-red-600">{fout}</p>}

        {modus === "melding" ? (
          <section className="card flex flex-col gap-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSoort("meerwerk")}
                className={`btn flex-1 text-sm ${soort === "meerwerk" ? "bg-accent text-white" : "bg-white text-donker border border-[#CFCCC5]"}`}
              >
                Meerwerk
              </button>
              <button
                type="button"
                onClick={() => setSoort("minderwerk")}
                className={`btn flex-1 text-sm ${soort === "minderwerk" ? "bg-accent text-white" : "bg-white text-donker border border-[#CFCCC5]"}`}
              >
                Minderwerk
              </button>
            </div>

            <div>
              <label className="label">Groep</label>
              <select className="input" value={offerteGroepId} onChange={(e) => setOfferteGroepId(e.target.value)}>
                <option value="">Buiten offerte</option>
                {data.groepen.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">Omschrijving</label>
              <textarea
                rows={3}
                className="input resize-none"
                placeholder="Wat is er meer/minder?"
                value={omschrijving}
                onChange={(e) => setOmschrijving(e.target.value)}
              />
            </div>

            <div className="flex gap-2">
              <div className="flex-1">
                <label className="label">Hoeveelheid</label>
                <input
                  className="input"
                  inputMode="decimal"
                  placeholder="0"
                  value={hoeveelheid}
                  onChange={(e) => setHoeveelheid(e.target.value)}
                />
              </div>
              <div className="flex-1">
                <label className="label">Eenheid</label>
                <div className="flex flex-wrap gap-1.5">
                  {EENHEID_KEUZES.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setEenheidKeuze(v)}
                      className={`btn min-h-[36px] px-3 text-xs ${
                        eenheidKeuze === v ? "bg-donker text-white" : "bg-white text-donker border border-[#CFCCC5]"
                      }`}
                    >
                      {v === "anders" ? "Anders" : v}
                    </button>
                  ))}
                </div>
                {eenheidKeuze === "anders" && (
                  <input
                    className="input mt-1.5"
                    placeholder="Typ de eenheid"
                    value={eenheidAnders}
                    onChange={(e) => setEenheidAnders(e.target.value)}
                  />
                )}
              </div>
            </div>

            <div>
              <label className="label">Wie gaf opdracht?</label>
              <div className="flex gap-2">
                {(["klant", "niels", "uitvoerder"] as OpdrachtDoor[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setOpdrachtDoor(v)}
                    className={`btn flex-1 text-xs ${opdrachtDoor === v ? "bg-donker text-white" : "bg-white text-donker border border-[#CFCCC5]"}`}
                  >
                    {v === "klant" ? "Klant" : v === "niels" ? "Niels" : "Uitvoerder"}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={klantGeinformeerd} onChange={(e) => setKlantGeinformeerd(e.target.checked)} />
              Klant is geïnformeerd
            </label>

            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={directeUitvoering} onChange={(e) => setDirecteUitvoering(e.target.checked)} />
                Direct uitvoeren
              </label>

              {directeUitvoering && (
                <div className="flex flex-col gap-3 rounded-lg bg-[#FDEEE5] p-3">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setAfrekening("vaste_prijs")}
                      className={`btn flex-1 text-xs ${afrekening === "vaste_prijs" ? "bg-donker text-white" : "bg-white text-donker border border-[#CFCCC5]"}`}
                    >
                      Vaste prijs
                    </button>
                    <button
                      type="button"
                      onClick={() => setAfrekening("regie")}
                      className={`btn flex-1 text-xs ${afrekening === "regie" ? "bg-donker text-white" : "bg-white text-donker border border-[#CFCCC5]"}`}
                    >
                      Regie
                    </button>
                  </div>

                  {afrekening === "regie" && (
                    <div className="flex flex-col gap-2">
                      <p className="text-xs font-semibold text-donker/70">Regie-uren per persoon</p>
                      {data.medewerkers.map((m) => (
                        <div key={m.id} className="flex items-center justify-between gap-2">
                          <span className="text-sm">{m.naam}</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.5"
                            min="0"
                            className="input max-w-[90px] text-right"
                            placeholder="0"
                            onChange={(e) =>
                              setRegieUren((prev) => ({ ...prev, [m.id]: parseFloat(e.target.value) || 0 }))
                            }
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  <div>
                    <p className="label">Handtekening klant</p>
                    {handtekeningBlob ? (
                      <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-sm">
                        <span>Handtekening vastgelegd</span>
                        <button type="button" className="text-accent" onClick={() => setHandtekeningBlob(null)}>
                          Opnieuw
                        </button>
                      </div>
                    ) : (
                      <HandtekeningPad onKlaar={setHandtekeningBlob} />
                    )}
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="label">Foto&apos;s</label>
              <div className="grid grid-cols-4 gap-2">
                {fotoFiles.map((f, i) => (
                  <div key={i} className="flex aspect-square items-center justify-center rounded-lg bg-[#E7E5E0] text-xs text-donker/60">
                    {f.name.slice(0, 10)}
                  </div>
                ))}
                <FotoKnop onBestanden={(bestanden) => setFotoFiles((prev) => [...prev, ...Array.from(bestanden)])} />
              </div>
            </div>

            <button type="button" disabled={versturen} onClick={versturenMelding} className="btn-primary min-h-[56px] w-full">
              {versturen ? "Bezig..." : directeUitvoering ? "Akkoord vastleggen" : "Melden"}
            </button>
          </section>
        ) : (
          <section className="card flex flex-col gap-3">
            <div>
              <label className="label">Oorzaak</label>
              <div className="flex flex-wrap gap-2">
                {(["leverancier", "onderaannemer", "klant", "anders"] as Oorzaak[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setBlokkadeOorzaak(v)}
                    className={`btn text-xs ${blokkadeOorzaak === v ? "bg-donker text-white" : "bg-white text-donker border border-[#CFCCC5]"}`}
                  >
                    {OORZAAK_LABELS[v]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="label">Gevolg</label>
              <textarea
                rows={3}
                className="input resize-none"
                placeholder="Wat is het gevolg van deze blokkade?"
                value={blokkadeGevolg}
                onChange={(e) => setBlokkadeGevolg(e.target.value)}
              />
            </div>
            <button type="button" disabled={versturen} onClick={versturenBlokkade} className="btn-primary min-h-[56px] w-full">
              {versturen ? "Bezig..." : "Blokkade melden"}
            </button>
          </section>
        )}

        <section className="card flex flex-col gap-3">
          <h2 className="text-base font-bold">Eerdere meldingen</h2>
          {data.meldingen.length === 0 && <p className="text-sm text-donker/60">Nog geen meldingen voor dit project.</p>}
          {data.meldingen.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-2 border-b border-[#E7E5E0] pb-2 last:border-0 last:pb-0">
              <div className="flex flex-col">
                <span className="text-sm font-medium">{m.omschrijving || "(geen omschrijving)"}</span>
                <span className="text-xs text-donker/60">
                  {m.soort === "meerwerk" ? "Meerwerk" : m.soort === "minderwerk" ? "Minderwerk" : "Blokkade"}
                  {m.oorzaak ? ` · ${OORZAAK_LABELS[m.oorzaak]}` : ""}
                </span>
              </div>
              <span className="whitespace-nowrap rounded bg-[#E7E5E0] px-2 py-1 text-xs font-semibold text-donker">
                {STATUS_LABELS[m.status]}
              </span>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
