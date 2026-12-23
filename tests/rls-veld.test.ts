import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Bewijst de kern-eis uit de bouwopdracht (§4): een gebruiker met rol "veld"
 * kan bedragen niet opvragen, ook niet via een directe API-aanroep -- niet
 * alleen omdat de interface ze niet toont.
 *
 * Maakt een tijdelijke Auth-gebruiker + medewerker (rol "veld") aan, logt
 * daarmee in, en probeert dan zowel de view als de kale basistabel te lezen.
 * Ruimt zichzelf altijd op, ook als een assertie faalt.
 */

const SUPABASE_URL = process.env.SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  db: { schema: "werkbon" },
  auth: { autoRefreshToken: false, persistSession: false },
});

const TEST_EMAIL = `rls-test-veld-${Date.now()}@werkbon.test`;
const TEST_WACHTWOORD = "test-wachtwoord-" + Math.random().toString(36).slice(2);

let authUserId: string;
let medewerkerId: string;
let projectId: string;
let groepId: string;
let offerteRegelId: string;

beforeAll(async () => {
  const { data: authUser, error: authErr } = await admin.auth.admin.createUser({
    email: TEST_EMAIL,
    password: TEST_WACHTWOORD,
    email_confirm: true,
  });
  if (authErr || !authUser.user) throw new Error(`Test-gebruiker aanmaken mislukt: ${authErr?.message}`);
  authUserId = authUser.user.id;

  const { data: medewerker, error: medErr } = await admin
    .from("medewerkers")
    .insert({ naam: "RLS Testgebruiker", rol: "veld", arbeidstype: "medewerker", auth_user_id: authUserId })
    .select("id")
    .single();
  if (medErr || !medewerker) throw new Error(`Medewerker aanmaken mislukt: ${medErr?.message}`);
  medewerkerId = medewerker.id;

  const { data: project } = await admin
    .from("projecten")
    .insert({ naam: "RLS-testproject", status: "actief" })
    .select("id")
    .single();
  projectId = project!.id;

  const { data: groep } = await admin
    .from("offerte_groepen")
    .insert({ project_id: projectId, pad: "Test - Fase", ruimte: "Test", fase: "Fase" })
    .select("id")
    .single();
  groepId = groep!.id;

  const { data: regel } = await admin
    .from("offerte_regels")
    .insert({ groep_id: groepId, omschrijving: "Testregel", regelsoort: "normaal", verkoopbedrag: 12345.67, eenheidsprijs: 100 })
    .select("id")
    .single();
  offerteRegelId = regel!.id;
});

afterAll(async () => {
  if (offerteRegelId) await admin.from("offerte_regels").delete().eq("id", offerteRegelId);
  if (groepId) await admin.from("offerte_groepen").delete().eq("id", groepId);
  if (projectId) await admin.from("projecten").delete().eq("id", projectId);
  if (medewerkerId) await admin.from("medewerkers").delete().eq("id", medewerkerId);
  if (authUserId) await admin.auth.admin.deleteUser(authUserId);
});

describe("RLS: rol 'veld' kan geen bedragen opvragen", () => {
  it("ziet NULL voor verkoopbedrag/eenheidsprijs via offerte_regels_view", async () => {
    const veld = createClient(SUPABASE_URL, ANON_KEY, { db: { schema: "werkbon" } });
    const { error: loginErr } = await veld.auth.signInWithPassword({ email: TEST_EMAIL, password: TEST_WACHTWOORD });
    expect(loginErr).toBeNull();

    const { data, error } = await veld
      .from("offerte_regels_view")
      .select("id, omschrijving, verkoopbedrag, eenheidsprijs")
      .eq("id", offerteRegelId)
      .single();

    expect(error).toBeNull();
    expect(data?.omschrijving).toBe("Testregel"); // niet-gevoelige velden blijven zichtbaar
    expect(data?.verkoopbedrag).toBeNull();
    expect(data?.eenheidsprijs).toBeNull();
  });

  it("krijgt een permission-denied bij een directe query op de basistabel", async () => {
    const veld = createClient(SUPABASE_URL, ANON_KEY, { db: { schema: "werkbon" } });
    await veld.auth.signInWithPassword({ email: TEST_EMAIL, password: TEST_WACHTWOORD });

    const { data, error } = await veld.from("offerte_regels").select("verkoopbedrag").eq("id", offerteRegelId).single();

    expect(data).toBeNull();
    expect(error).not.toBeNull();
  });
});
