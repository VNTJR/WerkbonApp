"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { maakLeverancier, registreerInkoop, koppelFotoAanInkoop } from "@/lib/inkoop/actions";
import type { Documentsoort, InkoopData, Koppelsoort } from "@/lib/inkoop/types";

const DOCUMENTSOORT_LABELS: Record<Documentsoort, string> = {
  bon: "Bon",
  factuur: "Factuur",
  pakbon: "Pakbon",
  po: "PO",
  retour: "Retour",
};

const STATUS_LABELS: Record<string, string> = {
  geregistreerd: "Geregistreerd",
  factuur_gematcht: "Factuur gematcht",
  goedgekeurd: "Goedgekeurd",
  betaald: "Betaald",
};

export function InkoopClient({ data }: { data: InkoopData }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [leveranciers, setLeveranciers] = useState(data.leveranciers);
  const [documentsoort, setDocumentsoort] = useState<Documentsoort>("bon");
  const [leverancierId, setLeverancierId] = useState("");
  const [nieuweLeverancier, setNieuweLeverancier] = useState("");
  const [nummer, setNummer] = useState("");
  const [bedrag, setBedrag] = useState("");
  const [koppelsoort, setKoppelsoort] = useState<Koppelsoort>("regels");
  const [offerteGroepId, setOfferteGroepId] = useState("");
  const [meldingId, setMeldingId] = useState("");
  const [geselecteerdeRegels, setGeselecteerdeRegels] = useState<Set<string>>(new Set());
  const [fotoFiles, setFotoFiles] = useState<File[]>([]);

  const [versturen, setVersturen] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);

  const regelsPerGroep = useMemo(() => {
    const m = new Map<string, typeof data.regels>();
    for (const r of data.regels) {
      if (!m.has(r.groepLabel)) m.set(r.groepLabel, []);
      m.get(r.groepLabel)!.push(r);
    }
    return m;
  }, [data]);

  function toggleRegel(id: string) {
    setGeselecteerdeRegels((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function nieuweLeverancierToevoegen() {
    if (!nieuweLeverancier.trim()) return;
    try {
      const { id } = await maakLeverancier(nieuweLeverancier.trim());
      const naam = nieuweLeverancier.trim();
      setLeveranciers((prev) => [...prev, { id, naam }].sort((a, b) => a.naam.localeCompare(b.naam)));
      setLeverancierId(id);
      setNieuweLeverancier("");
    } catch (err) {
      setFout(err instanceof Error ? err.message : "Leverancier toevoegen mislukt");
    }
  }

  function resetForm() {
    setDocumentsoort("bon");
    setLeverancierId("");
    setNummer("");
    setBedrag("");
    setKoppelsoort("regels");
    setOfferteGroepId("");
    setMeldingId("");
    setGeselecteerdeRegels(new Set());
    setFotoFiles([]);
  }

  async function versturenKlik() {
    setFout(null);
    if (koppelsoort === "groep" && !offerteGroepId) return setFout("Kies een groep.");
    if (koppelsoort === "melding" && !meldingId) return setFout("Kies een melding.");
    if (koppelsoort === "regels" && geselecteerdeRegels.size === 0) return setFout("Kies minstens één offerteregel.");

    setVersturen(true);
    try {
      const { inkoop_id } = await registreerInkoop({
        projectId: data.project.id,
        documentsoort,
        leverancierId: leverancierId || null,
        nummer: nummer.trim() || null,
        bedragExcl: bedrag ? parseFloat(bedrag.replace(",", ".")) : null,
        koppelsoort,
        offerteGroepId: offerteGroepId || null,
        meldingId: meldingId || null,
        offerteRegelIds: Array.from(geselecteerdeRegels),
      });

      for (const [i, bestand] of fotoFiles.entries()) {
        const pad = `${data.project.id}/inkoop/${inkoop_id}/${Date.now()}-${i}-${bestand.name}`;
        const { error } = await supabase.storage.from("werkbon-fotos").upload(pad, bestand);
        if (error) throw error;
        await koppelFotoAanInkoop(data.project.id, inkoop_id, pad);
      }

      setSucces("Inkoop geregistreerd.");
      resetForm();
      router.refresh();
    } catch (err) {
      setFout(err instanceof Error ? err.message : "Inkoop opslaan mislukt, probeer het nog eens.");
    } finally {
      setVersturen(false);
    }
  }

  function koppelingLabel(i: InkoopData["inkoopLijst"][number]) {
    if (i.koppelsoort === "regels") return `${i.aantal_gekoppelde_regels} regel(s)`;
    if (i.koppelsoort === "groep") return "Groep";
    if (i.koppelsoort === "melding") return "Melding";
    return "Buiten offerte";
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
        {succes && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">{succes}</p>}
        {fout && <p className="text-sm text-red-600">{fout}</p>}

        <section className="card flex flex-col gap-3">
          <h2 className="text-base font-bold">Inkoop registreren</h2>

          <div>
            <label className="label">Documentsoort</label>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(DOCUMENTSOORT_LABELS) as Documentsoort[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDocumentsoort(d)}
                  className={`btn text-xs ${documentsoort === d ? "bg-donker text-white" : "bg-white text-donker border border-[#CFCCC5]"}`}
                >
                  {DOCUMENTSOORT_LABELS[d]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label">Leverancier</label>
            <select className="input" value={leverancierId} onChange={(e) => setLeverancierId(e.target.value)}>
              <option value="">Geen / onbekend</option>
              {leveranciers.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.naam}
                </option>
              ))}
            </select>
            <div className="mt-1 flex gap-2">
              <input
                className="input"
                placeholder="Nieuwe leverancier toevoegen…"
                value={nieuweLeverancier}
                onChange={(e) => setNieuweLeverancier(e.target.value)}
              />
              <button type="button" onClick={nieuweLeverancierToevoegen} className="btn-secondary whitespace-nowrap text-sm">
                + Toevoegen
              </button>
            </div>
          </div>

          <div className="flex gap-2">
            <div className="flex-1">
              <label className="label">Nummer</label>
              <input className="input" placeholder="Bon-/factuurnummer" value={nummer} onChange={(e) => setNummer(e.target.value)} />
            </div>
            <div className="flex-1">
              <label className="label">Bedrag (optioneel)</label>
              <input
                className="input"
                inputMode="decimal"
                placeholder="0,00"
                value={bedrag}
                onChange={(e) => setBedrag(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="label">Koppelen aan</label>
            <div className="flex flex-wrap gap-2">
              {([
                ["regels", "Offerteregels"],
                ["groep", "Groep"],
                ["melding", "Melding"],
                ["buiten_offerte", "Buiten offerte"],
              ] as [Koppelsoort, string][]).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setKoppelsoort(v)}
                  className={`btn text-xs ${koppelsoort === v ? "bg-donker text-white" : "bg-white text-donker border border-[#CFCCC5]"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {koppelsoort === "regels" && (
            <div className="flex max-h-64 flex-col gap-3 overflow-y-auto rounded-lg border border-[#E7E5E0] p-2">
              {Array.from(regelsPerGroep.entries()).map(([groepLabel, regelsInGroep]) => (
                <div key={groepLabel}>
                  <p className="mb-1 text-xs font-semibold text-donker/60">{groepLabel}</p>
                  {regelsInGroep.map((r) => (
                    <label key={r.id} className="flex items-center gap-2 py-1 text-sm">
                      <input type="checkbox" checked={geselecteerdeRegels.has(r.id)} onChange={() => toggleRegel(r.id)} />
                      {r.omschrijving}
                    </label>
                  ))}
                </div>
              ))}
            </div>
          )}

          {koppelsoort === "groep" && (
            <div>
              <label className="label">Groep</label>
              <select className="input" value={offerteGroepId} onChange={(e) => setOfferteGroepId(e.target.value)}>
                <option value="">Kies een groep…</option>
                {data.groepen.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {koppelsoort === "melding" && (
            <div>
              <label className="label">Melding</label>
              <select className="input" value={meldingId} onChange={(e) => setMeldingId(e.target.value)}>
                <option value="">Kies een melding…</option>
                {data.meldingen.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.omschrijving || `(${m.soort}, geen omschrijving)`}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="label">Foto</label>
            <input
              type="file"
              accept="image/*"
              multiple
              className="input"
              onChange={(e) => setFotoFiles(e.target.files ? Array.from(e.target.files) : [])}
            />
            {fotoFiles.length > 0 && <p className="mt-1 text-xs text-donker/60">{fotoFiles.length} foto(&apos;s) geselecteerd</p>}
          </div>

          <button type="button" disabled={versturen} onClick={versturenKlik} className="btn-primary min-h-[56px] w-full">
            {versturen ? "Bezig..." : "Inkoop registreren"}
          </button>
        </section>

        <section className="card flex flex-col gap-3">
          <h2 className="text-base font-bold">Eerder geregistreerd</h2>
          {data.inkoopLijst.length === 0 && <p className="text-sm text-donker/60">Nog geen inkoop voor dit project.</p>}
          {data.inkoopLijst.map((i) => (
            <div key={i.id} className="flex items-center justify-between gap-2 border-b border-[#E7E5E0] pb-2 last:border-0 last:pb-0">
              <div className="flex flex-col">
                <span className="text-sm font-medium">
                  {DOCUMENTSOORT_LABELS[i.documentsoort]} {i.leverancier_naam ? `· ${i.leverancier_naam}` : ""}
                  {i.nummer ? ` · ${i.nummer}` : ""}
                </span>
                <span className="text-xs text-donker/60">
                  {koppelingLabel(i)}
                  {i.bedrag_excl != null ? ` · €${i.bedrag_excl.toFixed(2)}` : ""}
                </span>
              </div>
              <span className="whitespace-nowrap rounded bg-[#E7E5E0] px-2 py-1 text-xs font-semibold text-donker">
                {STATUS_LABELS[i.status]}
              </span>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
