"use server";

import { createClient } from "@/lib/supabase/server";
import type { StatusHistorieRow } from "./types";

type Entiteit = "melding" | "inkoop" | "werkbon";

const TABEL: Record<Entiteit, string> = {
  melding: "meldingen",
  inkoop: "inkoop",
  werkbon: "werkbonnen",
};

export async function zetStatus(entiteit: Entiteit, id: string, nieuweStatus: string): Promise<void> {
  const supabase = await createClient();
  const { data: medewerkerId } = await supabase.rpc("huidige_medewerker_id");

  const { data: huidige } = await supabase.from(TABEL[entiteit]).select("status").eq("id", id).single();

  const { error } = await supabase.from(TABEL[entiteit]).update({ status: nieuweStatus }).eq("id", id);
  if (error) throw new Error(`Status bijwerken mislukt: ${error.message}`);

  await supabase.from("statushistorie").insert({
    entiteit,
    entiteit_id: id,
    van: huidige?.status ?? null,
    naar: nieuweStatus,
    door: medewerkerId,
  });
}

export async function haalStatusHistorie(entiteit: Entiteit, id: string): Promise<StatusHistorieRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("statushistorie")
    .select("van, naar, op, door")
    .eq("entiteit", entiteit)
    .eq("entiteit_id", id)
    .order("op", { ascending: true });

  const rows = data ?? [];
  // "door" verwijst naar medewerkers(id) -- geen PostgREST-embed mogelijk
  // vanuit medewerkers_view (geen FK op een view), dus namen apart opzoeken.
  const medewerkerIds = [...new Set(rows.map((r) => r.door).filter(Boolean))];
  const { data: medewerkers } = medewerkerIds.length > 0
    ? await supabase.from("medewerkers_view").select("id, naam").in("id", medewerkerIds)
    : { data: [] as { id: string; naam: string }[] };
  const naamPerId = new Map((medewerkers ?? []).map((m) => [m.id, m.naam]));

  return rows.map((r) => ({
    van: r.van,
    naar: r.naar,
    op: r.op,
    door_naam: r.door ? naamPerId.get(r.door) ?? null : null,
  }));
}

/** Kantoor vult ontbrekende leverancier/bedrag aan vanuit de inbox (label "Aanvullen"). */
export async function vulInkoopAan(inkoopId: string, leverancierId: string | null, bedragExcl: number | null): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("inkoop")
    .update({ leverancier_id: leverancierId, bedrag_excl: bedragExcl })
    .eq("id", inkoopId);
  if (error) throw new Error(`Aanvullen mislukt: ${error.message}`);
}

export async function huidigeRol(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("huidige_rol");
  return data as string | null;
}
