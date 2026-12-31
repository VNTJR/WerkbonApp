import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Bewijst dat de *_kantoor_view-views (migratie 0008) echt op rol filteren,
 * ook bij een directe API-aanroep -- niet alleen omdat /kantoor redirect.
 * Maakt een "veld"- en een "kantoor"-testgebruiker aan, plus één rij in elke
 * afgeschermde view (via de service-role, die RLS omzeilt), en controleert
 * dat "veld" 0 rijen terugkrijgt terwijl "kantoor" de rij wel ziet.
 */

const SUPABASE_URL = process.env.SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  db: { schema: "werkbon" },
  auth: { autoRefreshToken: false, persistSession: false },
});

const WACHTWOORD = "test-wachtwoord-" + Math.random().toString(36).slice(2);
const VELD_EMAIL = `rls-test-kantoorview-veld-${Date.now()}@werkbon.test`;
const KANTOOR_EMAIL = `rls-test-kantoorview-kantoor-${Date.now()}@werkbon.test`;

let veldAuthUserId: string;
let kantoorAuthUserId: string;
let veldMedewerkerId: string;
let kantoorMedewerkerId: string;
let projectId: string;
let meldingId: string;

beforeAll(async () => {
  const { data: veldUser, error: veldErr } = await admin.auth.admin.createUser({
    email: VELD_EMAIL,
    password: WACHTWOORD,
    email_confirm: true,
  });
  if (veldErr || !veldUser.user) throw new Error(`Veld-testgebruiker aanmaken mislukt: ${veldErr?.message}`);
  veldAuthUserId = veldUser.user.id;

  const { data: kantoorUser, error: kantoorErr } = await admin.auth.admin.createUser({
    email: KANTOOR_EMAIL,
    password: WACHTWOORD,
    email_confirm: true,
  });
  if (kantoorErr || !kantoorUser.user) throw new Error(`Kantoor-testgebruiker aanmaken mislukt: ${kantoorErr?.message}`);
  kantoorAuthUserId = kantoorUser.user.id;

  const { data: veldMedewerker } = await admin
    .from("medewerkers")
    .insert({ naam: "RLS Testgebruiker (veld)", rol: "veld", arbeidstype: "medewerker", auth_user_id: veldAuthUserId })
    .select("id")
    .single();
  veldMedewerkerId = veldMedewerker!.id;

  const { data: kantoorMedewerker } = await admin
    .from("medewerkers")
    .insert({ naam: "RLS Testgebruiker (kantoor)", rol: "kantoor", arbeidstype: "medewerker", auth_user_id: kantoorAuthUserId })
    .select("id")
    .single();
  kantoorMedewerkerId = kantoorMedewerker!.id;

  const { data: project } = await admin.from("projecten").insert({ naam: "RLS-kantoorview-testproject", status: "actief" }).select("id").single();
  projectId = project!.id;

  const { data: melding } = await admin
    .from("meldingen")
    .insert({ project_id: projectId, soort: "meerwerk", omschrijving: "Testmelding voor kantoor-view", status: "gemeld" })
    .select("id")
    .single();
  meldingId = melding!.id;
});

afterAll(async () => {
  if (meldingId) await admin.from("meldingen").delete().eq("id", meldingId);
  if (projectId) await admin.from("projecten").delete().eq("id", projectId);
  if (veldMedewerkerId) await admin.from("medewerkers").delete().eq("id", veldMedewerkerId);
  if (kantoorMedewerkerId) await admin.from("medewerkers").delete().eq("id", kantoorMedewerkerId);
  if (veldAuthUserId) await admin.auth.admin.deleteUser(veldAuthUserId);
  if (kantoorAuthUserId) await admin.auth.admin.deleteUser(kantoorAuthUserId);
});

describe("RLS: meldingen_kantoor_view is echt kantoor/admin-only", () => {
  it("geeft 'veld' 0 rijen terug, ook al bestaat de rij", async () => {
    const veld = createClient(SUPABASE_URL, ANON_KEY, { db: { schema: "werkbon" } });
    const { error: loginErr } = await veld.auth.signInWithPassword({ email: VELD_EMAIL, password: WACHTWOORD });
    expect(loginErr).toBeNull();

    const { data, error } = await veld.from("meldingen_kantoor_view").select("id").eq("id", meldingId);
    expect(error).toBeNull();
    expect(data).toEqual([]);

    // Ter controle: dezelfde rij is wél zichtbaar via de gewone, niet
    // rol-afgeschermde meldingen_view -- dit bewijst dat de view zelf
    // filtert, niet dat de rij per ongeluk niet bestaat.
    const { data: viaGewoneView } = await veld.from("meldingen_view").select("id").eq("id", meldingId);
    expect(viaGewoneView?.length).toBe(1);
  });

  it("laat 'kantoor' de rij wel zien", async () => {
    const kantoor = createClient(SUPABASE_URL, ANON_KEY, { db: { schema: "werkbon" } });
    const { error: loginErr } = await kantoor.auth.signInWithPassword({ email: KANTOOR_EMAIL, password: WACHTWOORD });
    expect(loginErr).toBeNull();

    const { data, error } = await kantoor.from("meldingen_kantoor_view").select("id").eq("id", meldingId);
    expect(error).toBeNull();
    expect(data?.length).toBe(1);
  });
});
