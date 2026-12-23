import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  db: { schema: "werkbon" },
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  const { data: project } = await admin.from("projecten").select("id").ilike("naam", "%Bernhardlaan%").single();
  const { data: medewerker } = await admin.from("medewerkers").select("id, auth_user_id").single();
  const { data: user } = await admin.auth.admin.getUserById(medewerker!.auth_user_id);

  const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: user.user?.email ?? "",
  });
  if (linkErr || !linkData) throw new Error(`magic link mislukt: ${linkErr?.message}`);

  const asUser = createClient(SUPABASE_URL, ANON_KEY, { db: { schema: "werkbon" } });
  const { error: verifyErr } = await asUser.auth.verifyOtp({ type: "magiclink", token_hash: linkData.properties.hashed_token });
  if (verifyErr) throw new Error(`inloggen mislukt: ${verifyErr.message}`);

  const datum = "2099-02-02"; // unieke testdatum, raakt niets echts

  console.log("1) rpc huidige_medewerker_id");
  const { data: medewerkerId, error: rpcErr } = await asUser.rpc("huidige_medewerker_id");
  console.log(rpcErr ? `FOUT: ${JSON.stringify(rpcErr)}` : `ok: ${medewerkerId}`);

  console.log("2) upsert werkbonnen");
  const { data: werkbon, error: werkbonErr } = await asUser
    .from("werkbonnen")
    .upsert({ project_id: project!.id, datum, opmerking: "test", ingediend_door: medewerkerId }, { onConflict: "project_id,datum" })
    .select("id")
    .single();
  console.log(werkbonErr ? `FOUT: ${JSON.stringify(werkbonErr)}` : `ok: ${werkbon?.id}`);
  if (!werkbon) return;

  console.log("3) delete + insert werkbon_aanwezigheid");
  await asUser.from("werkbon_aanwezigheid").delete().eq("werkbon_id", werkbon.id);
  const { error: aanwErr } = await asUser.from("werkbon_aanwezigheid").insert({ werkbon_id: werkbon.id, medewerker_id: medewerker!.id, dagdeel: "heel" });
  console.log(aanwErr ? `FOUT: ${JSON.stringify(aanwErr)}` : "ok");

  console.log("4) insert voortgang");
  const { data: eenRegel } = await admin.from("offerte_regels").select("id").eq("regelsoort", "normaal").limit(1).single();
  const { error: voortgangErr } = await asUser.from("voortgang").insert({ werkbon_id: werkbon.id, offerte_regel_id: eenRegel!.id, percentage: 50 });
  console.log(voortgangErr ? `FOUT: ${JSON.stringify(voortgangErr)}` : "ok");

  console.log("5) upsert uren");
  const { error: urenErr } = await asUser
    .from("uren")
    .upsert({ werkbon_id: werkbon.id, medewerker_id: medewerker!.id, offerte_regel_id: eenRegel!.id, uren: 3 }, { onConflict: "werkbon_id,medewerker_id,offerte_regel_id" });
  console.log(urenErr ? `FOUT: ${JSON.stringify(urenErr)}` : "ok");

  // opruimen
  await admin.from("werkbonnen").delete().eq("id", werkbon.id);
  console.log("\n(testwerkbon opgeruimd)");
}

main().catch((e) => {
  console.error("SCRIPT FOUT:", e);
  process.exit(1);
});
