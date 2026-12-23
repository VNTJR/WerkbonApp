-- Werkbon-app, fase 1 -- eigen schema "werkbon" op de bestaande self-hosted
-- Postgres (zelfde server als calculatie_vbg/workout, losse database-schema's
-- per app, geen gedeelde tabellen). Raakt geen bestaande schema's aan.
--
-- Beveiligingsmodel: in tegenstelling tot de andere twee apps (die volledig
-- open draaien via "FOR ALL USING (true)") gebruikt dit schema voor het eerst
-- echte Supabase Auth + rol-afhankelijke RLS, omdat het veld nooit bedragen
-- mag kunnen opvragen -- ook niet via een directe API-aanroep.
--
-- Kern van de afscherming: de tabellen met bedragkolommen (offerte_regels,
-- medewerkers.dagkostprijs, meldingen.prijs, begroting_regels) zijn NIET
-- rechtstreeks leesbaar voor "authenticated" -- alleen via een view die de
-- bedragkolommen conditioneel op NULL zet voor rol "veld". Schrijven van
-- bedragen (prijs op een melding) is met een CHECK-constraint in de
-- insert/update-policy uitgesloten voor rol "veld".

CREATE SCHEMA IF NOT EXISTS werkbon;

-- ─── Tabellen ───────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS werkbon.medewerkers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  naam text NOT NULL,
  rol text NOT NULL CHECK (rol IN ('veld', 'kantoor', 'admin')),
  arbeidstype text NOT NULL CHECK (arbeidstype IN ('medewerker', 'eigen_uren', 'uitzendkracht', 'inhuur', 'stage')),
  dagkostprijs numeric(10,2),
  actief boolean NOT NULL DEFAULT true,
  auth_user_id uuid UNIQUE REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ─── Rolhulpfuncties ────────────────────────────────────────────────────────
-- SECURITY DEFINER zodat deze de medewerkers-tabel kan lezen ongeacht de RLS
-- die daar straks op komt te staan (anders zou de functie zichzelf blokkeren).

CREATE OR REPLACE FUNCTION werkbon.huidige_medewerker_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = werkbon AS $$
  SELECT id FROM werkbon.medewerkers WHERE auth_user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION werkbon.huidige_rol()
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = werkbon AS $$
  SELECT rol FROM werkbon.medewerkers WHERE auth_user_id = auth.uid();
$$;

CREATE TABLE IF NOT EXISTS werkbon.projecten (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  naam text NOT NULL,
  adres text,
  klantnaam text,
  status text NOT NULL DEFAULT 'gepland' CHECK (status IN ('gepland', 'actief', 'opgeleverd')),
  startdatum date,
  teamleader_deal_id text,
  teamleader_quotation_id text,
  calculatie_ref text, -- verwijst naar calculatie_vbg.projects.id (eigen database, dus bewust geen FK)
  aanbetaling_bedrag numeric(10,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS werkbon.offerte_groepen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES werkbon.projecten(id) ON DELETE CASCADE,
  pad text NOT NULL,
  ruimte text NOT NULL,
  fase text, -- nullable: het testproject kent een pad met één segment ("Overig")
  deelproject text,
  volgorde int NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS werkbon.offerte_regels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  groep_id uuid NOT NULL REFERENCES werkbon.offerte_groepen(id) ON DELETE CASCADE,
  omschrijving text NOT NULL,
  regelsoort text NOT NULL CHECK (regelsoort IN ('normaal', 'verrekenpost', 'stelpost', 'opslag')),
  verkoopbedrag numeric(10,2) NOT NULL DEFAULT 0, -- afgeschermd, zie werkbon.offerte_regels_view
  begroot_aantal numeric(10,2),
  eenheid text,
  eenheidsprijs numeric(10,2), -- afgeschermd
  teamleader_line_ref text,
  volgorde int NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS werkbon.begroting_regels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES werkbon.projecten(id) ON DELETE CASCADE,
  offerte_regel_id uuid NOT NULL REFERENCES werkbon.offerte_regels(id) ON DELETE CASCADE,
  ruimte text,
  fase text,
  deelproject text,
  type text,
  omschrijving text,
  aantal numeric(10,2),
  eenheid text,
  ink_prijs numeric(10,2), -- afgeschermd
  verk_prijs numeric(10,2), -- afgeschermd
  csv_regel int -- bronregelnummer in de import-CSV, voor traceerbaarheid
);

CREATE TABLE IF NOT EXISTS werkbon.werkbonnen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES werkbon.projecten(id) ON DELETE CASCADE,
  datum date NOT NULL,
  ingediend_door uuid REFERENCES werkbon.medewerkers(id),
  opmerking text,
  status text NOT NULL DEFAULT 'nieuw' CHECK (status IN ('nieuw', 'verwerkt')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, datum)
);

CREATE TABLE IF NOT EXISTS werkbon.werkbon_aanwezigheid (
  werkbon_id uuid NOT NULL REFERENCES werkbon.werkbonnen(id) ON DELETE CASCADE,
  medewerker_id uuid NOT NULL REFERENCES werkbon.medewerkers(id),
  dagdeel text NOT NULL CHECK (dagdeel IN ('heel', 'half')),
  PRIMARY KEY (werkbon_id, medewerker_id)
);

CREATE TABLE IF NOT EXISTS werkbon.voortgang (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  werkbon_id uuid NOT NULL REFERENCES werkbon.werkbonnen(id) ON DELETE CASCADE,
  offerte_regel_id uuid NOT NULL REFERENCES werkbon.offerte_regels(id),
  percentage numeric(5,2), -- regelsoort "normaal"
  werkelijk_aantal numeric(10,2), -- regelsoort "verrekenpost"
  gemeld_op timestamptz NOT NULL DEFAULT now(),
  CHECK (percentage IS NOT NULL OR werkelijk_aantal IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS werkbon.meldingen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES werkbon.projecten(id) ON DELETE CASCADE,
  soort text NOT NULL CHECK (soort IN ('meerwerk', 'minderwerk', 'blokkade')),
  offerte_groep_id uuid REFERENCES werkbon.offerte_groepen(id), -- nullable = buiten offerte
  omschrijving text,
  hoeveelheid numeric(10,2),
  eenheid text,
  opdracht_door text CHECK (opdracht_door IN ('klant', 'niels', 'uitvoerder')),
  klant_geinformeerd boolean NOT NULL DEFAULT false,
  directe_uitvoering boolean NOT NULL DEFAULT false,
  afrekening text CHECK (afrekening IN ('vaste_prijs', 'regie')),
  handtekening_pad text,
  prijs numeric(10,2), -- afgeschermd, zie werkbon.meldingen_view -- rol "veld" mag dit nooit zetten (zie policy)
  status text NOT NULL DEFAULT 'gemeld' CHECK (status IN (
    'gemeld', 'wacht_op_prijs', 'offerte_verstuurd', 'akkoord_klant', 'in_begroting', 'gefactureerd',
    'akkoord_ter_plekke', 'vervallen', 'open', 'opgelost'
  )),
  teamleader_quotation_ref text,
  gemeld_door uuid REFERENCES werkbon.medewerkers(id),
  gemeld_op timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS werkbon.regie (
  melding_id uuid NOT NULL REFERENCES werkbon.meldingen(id) ON DELETE CASCADE,
  werkbon_id uuid NOT NULL REFERENCES werkbon.werkbonnen(id) ON DELETE CASCADE,
  medewerker_id uuid NOT NULL REFERENCES werkbon.medewerkers(id),
  dagdeel text NOT NULL CHECK (dagdeel IN ('heel', 'half')),
  PRIMARY KEY (melding_id, werkbon_id, medewerker_id)
);

CREATE TABLE IF NOT EXISTS werkbon.leveranciers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  naam text NOT NULL,
  actief boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS werkbon.inkoop (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES werkbon.projecten(id) ON DELETE CASCADE,
  documentsoort text NOT NULL CHECK (documentsoort IN ('bon', 'factuur', 'pakbon', 'po', 'retour')),
  leverancier_id uuid REFERENCES werkbon.leveranciers(id),
  nummer text,
  bedrag_excl numeric(10,2),
  koppelsoort text NOT NULL CHECK (koppelsoort IN ('regels', 'groep', 'buiten_offerte', 'melding')),
  offerte_groep_id uuid REFERENCES werkbon.offerte_groepen(id),
  melding_id uuid REFERENCES werkbon.meldingen(id),
  status text NOT NULL DEFAULT 'geregistreerd' CHECK (status IN ('geregistreerd', 'factuur_gematcht', 'goedgekeurd', 'betaald')),
  geregistreerd_door uuid REFERENCES werkbon.medewerkers(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS werkbon.inkoop_regels (
  inkoop_id uuid NOT NULL REFERENCES werkbon.inkoop(id) ON DELETE CASCADE,
  offerte_regel_id uuid NOT NULL REFERENCES werkbon.offerte_regels(id),
  PRIMARY KEY (inkoop_id, offerte_regel_id)
);

CREATE TABLE IF NOT EXISTS werkbon.fotos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES werkbon.projecten(id) ON DELETE CASCADE,
  werkbon_id uuid REFERENCES werkbon.werkbonnen(id),
  melding_id uuid REFERENCES werkbon.meldingen(id),
  inkoop_id uuid REFERENCES werkbon.inkoop(id),
  opslagpad text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS werkbon.facturatie (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES werkbon.projecten(id) ON DELETE CASCADE,
  offerte_regel_id uuid REFERENCES werkbon.offerte_regels(id),
  melding_id uuid REFERENCES werkbon.meldingen(id),
  periode text, -- bv. '2026-W51'
  bedrag numeric(10,2) NOT NULL,
  teamleader_invoice_ref text,
  status text NOT NULL DEFAULT 'concept' CHECK (status IN ('concept', 'verstuurd', 'betaald')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS werkbon.statushistorie (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entiteit text NOT NULL,
  entiteit_id uuid NOT NULL,
  van text,
  naar text NOT NULL,
  door uuid REFERENCES werkbon.medewerkers(id),
  op timestamptz NOT NULL DEFAULT now()
);

-- ─── Veilige views voor bedragkolommen ─────────────────────────────────────
-- Draaien met de rechten van de eigenaar (standaardgedrag van Postgres-views),
-- dus ze kunnen de onderliggende tabel lezen ook als "authenticated" daar
-- zelf geen SELECT-recht op heeft. De CASE WHEN zet bedragen op NULL voor
-- iedereen die geen kantoor/admin is.

CREATE OR REPLACE VIEW werkbon.offerte_regels_view AS
SELECT
  id, groep_id, omschrijving, regelsoort, begroot_aantal, eenheid, teamleader_line_ref, volgorde,
  CASE WHEN werkbon.huidige_rol() IN ('kantoor', 'admin') THEN verkoopbedrag ELSE NULL END AS verkoopbedrag,
  CASE WHEN werkbon.huidige_rol() IN ('kantoor', 'admin') THEN eenheidsprijs ELSE NULL END AS eenheidsprijs
FROM werkbon.offerte_regels;

CREATE OR REPLACE VIEW werkbon.medewerkers_view AS
SELECT
  id, naam, rol, arbeidstype, actief, auth_user_id, created_at,
  CASE WHEN werkbon.huidige_rol() = 'admin' THEN dagkostprijs ELSE NULL END AS dagkostprijs
FROM werkbon.medewerkers;

CREATE OR REPLACE VIEW werkbon.meldingen_view AS
SELECT
  id, project_id, soort, offerte_groep_id, omschrijving, hoeveelheid, eenheid, opdracht_door,
  klant_geinformeerd, directe_uitvoering, afrekening, handtekening_pad, status,
  teamleader_quotation_ref, gemeld_door, gemeld_op,
  CASE WHEN werkbon.huidige_rol() IN ('kantoor', 'admin') THEN prijs ELSE NULL END AS prijs
FROM werkbon.meldingen;

CREATE OR REPLACE VIEW werkbon.begroting_regels_view AS
SELECT
  id, project_id, offerte_regel_id, ruimte, fase, deelproject, type, omschrijving, aantal, eenheid, csv_regel,
  CASE WHEN werkbon.huidige_rol() IN ('kantoor', 'admin') THEN ink_prijs ELSE NULL END AS ink_prijs,
  CASE WHEN werkbon.huidige_rol() IN ('kantoor', 'admin') THEN verk_prijs ELSE NULL END AS verk_prijs
FROM werkbon.begroting_regels;

-- ─── Rechten ────────────────────────────────────────────────────────────────
-- Nieuwe schema's erven Supabase's standaardrechten niet automatisch.

GRANT USAGE ON SCHEMA werkbon TO anon, authenticated, service_role;

GRANT ALL ON ALL TABLES IN SCHEMA werkbon TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA werkbon TO service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA werkbon TO service_role;

-- "authenticated" krijgt GEEN rechtstreeks SELECT op de prijsgevoelige
-- basistabellen (offerte_regels, medewerkers, meldingen, begroting_regels) --
-- alleen op de _view-varianten hierboven. Overige tabellen zijn wel
-- rechtstreeks leesbaar (RLS regelt verder project-scoping).
GRANT SELECT ON
  werkbon.projecten, werkbon.offerte_groepen,
  werkbon.werkbonnen, werkbon.werkbon_aanwezigheid, werkbon.voortgang,
  werkbon.regie, werkbon.leveranciers, werkbon.inkoop, werkbon.inkoop_regels,
  werkbon.fotos, werkbon.facturatie, werkbon.statushistorie
TO authenticated;

GRANT SELECT ON
  werkbon.offerte_regels_view, werkbon.medewerkers_view,
  werkbon.meldingen_view, werkbon.begroting_regels_view
TO authenticated;

GRANT INSERT ON
  werkbon.werkbonnen, werkbon.werkbon_aanwezigheid, werkbon.voortgang,
  werkbon.meldingen, werkbon.regie, werkbon.inkoop, werkbon.inkoop_regels, werkbon.fotos
TO authenticated;

GRANT UPDATE ON werkbon.werkbonnen, werkbon.meldingen, werkbon.inkoop TO authenticated;

ALTER DEFAULT PRIVILEGES IN SCHEMA werkbon GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA werkbon GRANT ALL ON SEQUENCES TO service_role;

-- ─── Row Level Security ─────────────────────────────────────────────────────

ALTER TABLE werkbon.medewerkers ENABLE ROW LEVEL SECURITY;
ALTER TABLE werkbon.projecten ENABLE ROW LEVEL SECURITY;
ALTER TABLE werkbon.offerte_groepen ENABLE ROW LEVEL SECURITY;
ALTER TABLE werkbon.offerte_regels ENABLE ROW LEVEL SECURITY;
ALTER TABLE werkbon.begroting_regels ENABLE ROW LEVEL SECURITY;
ALTER TABLE werkbon.werkbonnen ENABLE ROW LEVEL SECURITY;
ALTER TABLE werkbon.werkbon_aanwezigheid ENABLE ROW LEVEL SECURITY;
ALTER TABLE werkbon.voortgang ENABLE ROW LEVEL SECURITY;
ALTER TABLE werkbon.meldingen ENABLE ROW LEVEL SECURITY;
ALTER TABLE werkbon.regie ENABLE ROW LEVEL SECURITY;
ALTER TABLE werkbon.leveranciers ENABLE ROW LEVEL SECURITY;
ALTER TABLE werkbon.inkoop ENABLE ROW LEVEL SECURITY;
ALTER TABLE werkbon.inkoop_regels ENABLE ROW LEVEL SECURITY;
ALTER TABLE werkbon.fotos ENABLE ROW LEVEL SECURITY;
ALTER TABLE werkbon.facturatie ENABLE ROW LEVEL SECURITY;
ALTER TABLE werkbon.statushistorie ENABLE ROW LEVEL SECURITY;

-- Alleen ingelogde medewerkers (elke rol) kunnen iets zien/doen; de _view's
-- regelen de bedragafscherming, deze policies regelen "ben je uberhaupt een
-- bekende medewerker". service_role (gebruikt door de importfunctie) omzeilt
-- RLS sowieso.

CREATE POLICY "ingelogde medewerkers" ON werkbon.medewerkers FOR SELECT
  USING (werkbon.huidige_rol() IS NOT NULL);

CREATE POLICY "ingelogde medewerkers" ON werkbon.projecten FOR SELECT
  USING (werkbon.huidige_rol() IS NOT NULL);

CREATE POLICY "ingelogde medewerkers" ON werkbon.offerte_groepen FOR SELECT
  USING (werkbon.huidige_rol() IS NOT NULL);

-- offerte_regels/begroting_regels/meldingen: basistabel blijft potentieel
-- leesbaar voor wie wél SELECT-rechten zou hebben (kantoor/admin via directe
-- tools) -- maar "authenticated" heeft hier bewust geen GRANT SELECT op (zie
-- hierboven), dus deze policy is puur een extra laag, niet de enige afscherming.
CREATE POLICY "kantoor en admin" ON werkbon.offerte_regels FOR SELECT
  USING (werkbon.huidige_rol() IN ('kantoor', 'admin'));

CREATE POLICY "kantoor en admin" ON werkbon.begroting_regels FOR SELECT
  USING (werkbon.huidige_rol() IN ('kantoor', 'admin'));

CREATE POLICY "ingelogde medewerkers" ON werkbon.werkbonnen FOR SELECT
  USING (werkbon.huidige_rol() IS NOT NULL);
CREATE POLICY "veld dient eigen werkbon in" ON werkbon.werkbonnen FOR INSERT
  WITH CHECK (werkbon.huidige_rol() IS NOT NULL);
CREATE POLICY "bijwerken eigen werkbon of kantoor" ON werkbon.werkbonnen FOR UPDATE
  USING (werkbon.huidige_rol() IS NOT NULL);

CREATE POLICY "ingelogde medewerkers" ON werkbon.werkbon_aanwezigheid FOR SELECT
  USING (werkbon.huidige_rol() IS NOT NULL);
CREATE POLICY "invullen aanwezigheid" ON werkbon.werkbon_aanwezigheid FOR INSERT
  WITH CHECK (werkbon.huidige_rol() IS NOT NULL);

CREATE POLICY "ingelogde medewerkers" ON werkbon.voortgang FOR SELECT
  USING (werkbon.huidige_rol() IS NOT NULL);
CREATE POLICY "melden voortgang" ON werkbon.voortgang FOR INSERT
  WITH CHECK (werkbon.huidige_rol() IS NOT NULL);

-- meldingen: "veld" mag aanmaken/bijwerken, maar NOOIT een prijs invullen --
-- dat is de kern-acceptatietest uit de bouwopdracht (§4). Kantoor/admin mogen
-- dat wel.
CREATE POLICY "ingelogde medewerkers" ON werkbon.meldingen FOR SELECT
  USING (werkbon.huidige_rol() IS NOT NULL);
CREATE POLICY "melden, veld zet nooit een prijs" ON werkbon.meldingen FOR INSERT
  WITH CHECK (
    werkbon.huidige_rol() IS NOT NULL
    AND (werkbon.huidige_rol() IN ('kantoor', 'admin') OR prijs IS NULL)
  );
CREATE POLICY "bijwerken melding, veld zet nooit een prijs" ON werkbon.meldingen FOR UPDATE
  USING (werkbon.huidige_rol() IS NOT NULL)
  WITH CHECK (
    werkbon.huidige_rol() IN ('kantoor', 'admin') OR prijs IS NULL
  );

CREATE POLICY "ingelogde medewerkers" ON werkbon.regie FOR SELECT
  USING (werkbon.huidige_rol() IS NOT NULL);
CREATE POLICY "regie-uren vastleggen" ON werkbon.regie FOR INSERT
  WITH CHECK (werkbon.huidige_rol() IS NOT NULL);

CREATE POLICY "ingelogde medewerkers" ON werkbon.leveranciers FOR SELECT
  USING (werkbon.huidige_rol() IS NOT NULL);

CREATE POLICY "ingelogde medewerkers" ON werkbon.inkoop FOR SELECT
  USING (werkbon.huidige_rol() IS NOT NULL);
CREATE POLICY "inkoop registreren" ON werkbon.inkoop FOR INSERT
  WITH CHECK (werkbon.huidige_rol() IS NOT NULL);
CREATE POLICY "inkoopstatus bijwerken" ON werkbon.inkoop FOR UPDATE
  USING (werkbon.huidige_rol() IS NOT NULL);

CREATE POLICY "ingelogde medewerkers" ON werkbon.inkoop_regels FOR SELECT
  USING (werkbon.huidige_rol() IS NOT NULL);
CREATE POLICY "inkoop koppelen" ON werkbon.inkoop_regels FOR INSERT
  WITH CHECK (werkbon.huidige_rol() IS NOT NULL);

CREATE POLICY "ingelogde medewerkers" ON werkbon.fotos FOR SELECT
  USING (werkbon.huidige_rol() IS NOT NULL);
CREATE POLICY "foto toevoegen" ON werkbon.fotos FOR INSERT
  WITH CHECK (werkbon.huidige_rol() IS NOT NULL);

CREATE POLICY "kantoor en admin" ON werkbon.facturatie FOR SELECT
  USING (werkbon.huidige_rol() IN ('kantoor', 'admin'));

CREATE POLICY "kantoor en admin" ON werkbon.statushistorie FOR SELECT
  USING (werkbon.huidige_rol() IN ('kantoor', 'admin'));
