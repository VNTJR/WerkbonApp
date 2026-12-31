"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { maakLeverancier, registreerInkoop, koppelFotoAanInkoop } from "@/lib/inkoop/actions";
import { uploadFoto } from "@/lib/storage/uploadFoto";
import { FotoKnop } from "@/components/FotoKnop";
import type { Documentsoort, InkoopData, Koppelsoort, LeverancierRow } from "@/lib/inkoop/types";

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

function fmtEuroNL(n: number): string {
  return n.toLocaleString("nl-NL", { style: "currency", currency: "EUR" });
}

export function InkoopClient({ data }: { data: InkoopData }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [leveranciers, setLeveranciers] = useState(data.leveranciers);
  const [leverancierId, setLeverancierId] = useState("");
  const [leverancierQuery, setLeverancierQuery] = useState("");
  const [leverancierOpen, setLeverancierOpen] = useState(false);
  const [bedrag, setBedrag] = useState("");
  const [nummer, setNummer] = useState("");
  const [documentsoort, setDocumentsoort] = useState<Documentsoort>("bon");
  const [koppelsoort, setKoppelsoort] = useState<Koppelsoort>("regels");
  const [offerteGroepId, setOfferteGroepId] = useState("");
  const [meldingId, setMeldingId] = useState("");
  const [geselecteerdeRegels, setGeselecteerdeRegels] = useState<Set<string>>(new Set());
  const [regelZoek, setRegelZoek] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [fotoFiles, setFotoFiles] = useState<File[]>([]);

  const [versturen, setVersturen] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);

  // Meest recent gebruikte leveranciers eerst -- inkoopLijst staat al op
  // created_at aflopend, dus eerste voorkomen per leverancier_id = meest recent.
  const recenteLeverancierIds = useMemo(() => {
    const ids: string[] = [];
    for (const i of data.inkoopLijst) {
      if (i.leverancier_id && !ids.includes(i.leverancier_id)) ids.push(i.leverancier_id);
    }
    return ids;
  }, [data.inkoopLijst]);

  const leverancierResultaten = useMemo(() => {
    const query = leverancierQuery.trim().toLowerCase();
    const matches = query ? leveranciers.filter((l) => l.naam.toLowerCase().includes(query)) : leveranciers;
    return [...matches].sort((a, b) => {
      const ra = recenteLeverancierIds.indexOf(a.id);
      const rb = recenteLeverancierIds.indexOf(b.id);
      if (ra === -1 && rb === -1) return a.naam.localeCompare(b.naam);
      if (ra === -1) return 1;
      if (rb === -1) return -1;
      return ra - rb;
    });
  }, [leveranciers, leverancierQuery, recenteLeverancierIds]);

  const bestaatExact = leveranciers.some((l) => l.naam.toLowerCase() === leverancierQuery.trim().toLowerCase());

  const regelsPerGroep = useMemo(() => {
    const m = new Map<string, typeof data.regels>();
    const query = regelZoek.trim().toLowerCase();
    for (const r of data.regels) {
      if (query && !r.omschrijving.toLowerCase().includes(query)) continue;
      if (!m.has(r.groepLabel)) m.set(r.groepLabel, []);
      m.get(r.groepLabel)!.push(r);
    }
    return m;
  }, [data, regelZoek]);

  function kiesLeverancier(l: LeverancierRow) {
    setLeverancierId(l.id);
    setLeverancierQuery(l.naam);
    setLeverancierOpen(false);
  }

  function wisLeverancier() {
    setLeverancierId("");
    setLeverancierQuery("");
  }

  async function nieuweLeverancierToevoegen() {
    const naam = leverancierQuery.trim();
    if (!naam) return;
    try {
      const { id } = await maakLeverancier(naam);
      setLeveranciers((prev) => [...prev, { id, naam }].sort((a, b) => a.naam.localeCompare(b.naam)));
      kiesLeverancier({ id, naam });
    } catch (err) {
      setFout(err instanceof Error ? err.message : "Leverancier toevoegen mislukt");
    }
  }

  function toggleRegel(id: string) {
    setGeselecteerdeRegels((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function resetForm() {
    wisLeverancier();
    setBedrag("");
    setNummer("");
    setDocumentsoort("bon");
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

      for (const bestand of fotoFiles) {
        const pad = await uploadFoto(supabase, bestand, `${data.project.id}/inkoop/${inkoop_id}`);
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
            <label className="label">Foto</label>
            <div className="grid grid-cols-4 gap-2">
              {fotoFiles.map((f, i) => (
                <div key={i} className="flex aspect-square items-center justify-center rounded-lg bg-[#E7E5E0] text-xs text-donker/60">
                  {f.name.slice(0, 10)}
                </div>
              ))}
              <FotoKnop camera onBestanden={(bestanden) => setFotoFiles((prev) => [...prev, ...Array.from(bestanden)])} />
            </div>
          </div>

          <div className="relative">
            <label className="label">Leverancier</label>
            <div className="flex gap-2">
              <input
                className="input"
                placeholder="Zoek of typ een leveranciernaam…"
                value={leverancierQuery}
                onChange={(e) => {
                  setLeverancierQuery(e.target.value);
                  setLeverancierId("");
                  setLeverancierOpen(true);
                }}
                onFocus={() => setLeverancierOpen(true)}
                onBlur={() => setTimeout(() => setLeverancierOpen(false), 150)}
              />
              {leverancierQuery && (
                <button type="button" onClick={wisLeverancier} className="btn-secondary whitespace-nowrap text-sm">
                  Wissen
                </button>
              )}
            </div>
            {leverancierOpen && (
              <div className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-[#CFCCC5] bg-white shadow-lg">
                {leverancierResultaten.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onMouseDown={() => kiesLeverancier(l)}
                    className={`block w-full px-3 py-2 text-left text-sm hover:bg-achtergrond ${
                      recenteLeverancierIds.includes(l.id) ? "font-semibold" : ""
                    }`}
                  >
                    {l.naam}
                  </button>
                ))}
                {leverancierQuery.trim() && !bestaatExact && (
                  <button
                    type="button"
                    onMouseDown={nieuweLeverancierToevoegen}
                    className="block w-full px-3 py-2 text-left text-sm font-semibold text-accent hover:bg-achtergrond"
                  >
                    + Toevoegen &quot;{leverancierQuery.trim()}&quot;
                  </button>
                )}
                {leverancierResultaten.length === 0 && !leverancierQuery.trim() && (
                  <p className="px-3 py-2 text-sm text-donker/60">Typ om te zoeken of een nieuwe leverancier toe te voegen.</p>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="label">Bedrag (optioneel, excl. btw)</label>
            <input
              className="input"
              inputMode="decimal"
              placeholder="0,00"
              value={bedrag}
              onChange={(e) => setBedrag(e.target.value)}
            />
          </div>

          <div>
            <label className="label">Nummer</label>
            <input className="input" placeholder="Bon-/factuurnummer" value={nummer} onChange={(e) => setNummer(e.target.value)} />
          </div>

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
            <div className="flex flex-col gap-2">
              <input
                className="input"
                placeholder="Zoek offerteregel…"
                value={regelZoek}
                onChange={(e) => setRegelZoek(e.target.value)}
              />
              <div className="flex max-h-64 flex-col gap-1 overflow-y-auto rounded-lg border border-[#E7E5E0] p-2">
                {Array.from(regelsPerGroep.entries()).map(([groepLabel, regelsInGroep]) => {
                  const isOpen = regelZoek.trim() !== "" || !!open[groepLabel];
                  const aantalGeselecteerd = regelsInGroep.filter((r) => geselecteerdeRegels.has(r.id)).length;
                  return (
                    <div key={groepLabel}>
                      <button
                        type="button"
                        onClick={() => setOpen((p) => ({ ...p, [groepLabel]: !p[groepLabel] }))}
                        className="flex w-full items-center justify-between py-1 text-left"
                      >
                        <span className="text-xs font-semibold text-donker/60">{groepLabel}</span>
                        <span className="text-xs text-donker/60">
                          {aantalGeselecteerd > 0 ? `${aantalGeselecteerd} gekozen · ` : ""}
                          {isOpen ? "▾" : "▸"}
                        </span>
                      </button>
                      {isOpen &&
                        regelsInGroep.map((r) => (
                          <label key={r.id} className="flex items-center gap-2 py-1 text-sm">
                            <input type="checkbox" checked={geselecteerdeRegels.has(r.id)} onChange={() => toggleRegel(r.id)} />
                            {r.omschrijving}
                          </label>
                        ))}
                    </div>
                  );
                })}
                {regelsPerGroep.size === 0 && <p className="text-sm text-donker/60">Geen offerteregels gevonden.</p>}
              </div>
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
                  {i.bedrag_excl != null ? ` · ${fmtEuroNL(i.bedrag_excl)} excl. btw` : ""}
                </span>
              </div>
              <span className="whitespace-nowrap rounded bg-[#E7E5E0] px-2 py-1 text-xs font-semibold text-donker">
                {i.leverancier_naam == null || i.bedrag_excl == null ? "Aanvullen" : STATUS_LABELS[i.status]}
              </span>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
