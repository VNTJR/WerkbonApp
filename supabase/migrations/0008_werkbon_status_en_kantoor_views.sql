-- Fase 1 (werkbonapp-verbeteren).

-- 1) Projectstatus: bestond al (gepland/actief/opgeleverd, migratie 0001).
--    Niels heeft gekozen om deze te hergebruiken i.p.v. een los
--    lopend/afgerond/gearchiveerd-veld: gepland+actief = "lopend" op het
--    dashboard, opgeleverd = "afgerond". Alleen "gearchiveerd" is nieuw.
--    Additief: de CHECK wordt verbreed, geen kolom/waarde verdwijnt of
--    wijzigt van naam.
ALTER TABLE werkbon.projecten DROP CONSTRAINT projecten_status_check;
ALTER TABLE werkbon.projecten ADD CONSTRAINT projecten_status_check
  CHECK (status IN ('gepland', 'actief', 'opgeleverd', 'gearchiveerd'));

-- 2) Kantoor-only views voor de inbox (/kantoor) en het totaaldashboard
--    (/dashboard): die pagina's zijn al server-side geblokkeerd voor "veld"
--    (redirect), maar de onderliggende tabellen/views (werkbonnen,
--    meldingen_view, inkoop, fotos, voortgang, uren) zijn tot nu toe voor
--    élke ingelogde medewerker leesbaar -- dus ook cross-project, ook via
--    een rechtstreekse API-aanroep die de pagina overslaat. Dat is precies
--    wat uitgangspunt 1 ("dwing dit af op de server EN in de
--    databaserechten") wil voorkomen voor de inbox/het totaaldashboard.
--
--    Deze views filteren zichzelf op rol (zelfde patroon als de bestaande
--    bedrag-views) -- "veld" krijgt via deze views altijd 0 rijen terug, ook
--    bij een directe aanroep. De ONDERLIGGENDE tabellen/views blijven
--    ongewijzigd leesbaar voor "veld": die heeft ze nodig voor zijn eigen,
--    per-project werkbon/inkoop/meerwerk-schermen (nog niet project-
--    gescoped -- bewust een kleinere stap, zie overleg).
--
--    werkbonnen + werkbon_aanwezigheid worden als twee aparte views
--    gezet (i.p.v. met een PostgREST-embed): een embed kan niet
--    automatisch gedetecteerd worden als de basis een view is i.p.v. een
--    tabel (zelfde beperking die we eerder al tegenkwamen bij
--    statushistorie/medewerkers_view).

CREATE OR REPLACE VIEW werkbon.werkbonnen_kantoor_view AS
SELECT * FROM werkbon.werkbonnen WHERE werkbon.huidige_rol() IN ('kantoor', 'admin');

CREATE OR REPLACE VIEW werkbon.werkbon_aanwezigheid_kantoor_view AS
SELECT * FROM werkbon.werkbon_aanwezigheid WHERE werkbon.huidige_rol() IN ('kantoor', 'admin');

CREATE OR REPLACE VIEW werkbon.meldingen_kantoor_view AS
SELECT * FROM werkbon.meldingen_view WHERE werkbon.huidige_rol() IN ('kantoor', 'admin');

-- Leverancier-naam er meteen bij (i.p.v. een embed), zelfde reden als boven.
CREATE OR REPLACE VIEW werkbon.inkoop_kantoor_view AS
SELECT i.*, l.naam AS leverancier_naam
FROM werkbon.inkoop i
LEFT JOIN werkbon.leveranciers l ON l.id = i.leverancier_id
WHERE werkbon.huidige_rol() IN ('kantoor', 'admin');

CREATE OR REPLACE VIEW werkbon.fotos_kantoor_view AS
SELECT * FROM werkbon.fotos WHERE werkbon.huidige_rol() IN ('kantoor', 'admin');

CREATE OR REPLACE VIEW werkbon.voortgang_kantoor_view AS
SELECT * FROM werkbon.voortgang WHERE werkbon.huidige_rol() IN ('kantoor', 'admin');

CREATE OR REPLACE VIEW werkbon.uren_kantoor_view AS
SELECT * FROM werkbon.uren WHERE werkbon.huidige_rol() IN ('kantoor', 'admin');

GRANT SELECT ON
  werkbon.werkbonnen_kantoor_view, werkbon.werkbon_aanwezigheid_kantoor_view,
  werkbon.meldingen_kantoor_view, werkbon.inkoop_kantoor_view,
  werkbon.fotos_kantoor_view, werkbon.voortgang_kantoor_view, werkbon.uren_kantoor_view
TO authenticated;

NOTIFY pgrst, 'reload schema';
