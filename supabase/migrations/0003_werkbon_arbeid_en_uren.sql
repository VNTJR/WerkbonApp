-- 1) Offerteregels markeren als "arbeid" (puur opgebouwd uit arbeids-
--    calculatieregels: Medewerker/Eigen uren/Uitzendkracht/Inhuur) -- alleen
--    die regels tonen voortgang in het veld, materiaal/materieel wordt via
--    het dashboard bijgehouden. Wordt gezet bij import, zie importeerOfferteProject.
ALTER TABLE werkbon.offerte_regels ADD COLUMN IF NOT EXISTS arbeid boolean NOT NULL DEFAULT false;

CREATE OR REPLACE VIEW werkbon.offerte_regels_view AS
SELECT
  id, groep_id, omschrijving, regelsoort, begroot_aantal, eenheid, teamleader_line_ref, volgorde,
  CASE WHEN werkbon.huidige_rol() IN ('kantoor', 'admin') THEN verkoopbedrag ELSE NULL END AS verkoopbedrag,
  CASE WHEN werkbon.huidige_rol() IN ('kantoor', 'admin') THEN eenheidsprijs ELSE NULL END AS eenheidsprijs,
  arbeid
FROM werkbon.offerte_regels;

-- 2) Daadwerkelijk gewerkte uren per persoon per offerteregel (voor
--    nacalculatie van de arbeidsposten) -- los van werkbon_aanwezigheid
--    (dat blijft puur dagdelen, geen uren) en los van voortgang (percentage/
--    aantal, geen uren). Eén rij per (werkbon, medewerker, offerteregel):
--    een correctie op dezelfde dag werkt bij i.p.v. toe te voegen.
CREATE TABLE IF NOT EXISTS werkbon.uren (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  werkbon_id uuid NOT NULL REFERENCES werkbon.werkbonnen(id) ON DELETE CASCADE,
  medewerker_id uuid NOT NULL REFERENCES werkbon.medewerkers(id),
  offerte_regel_id uuid NOT NULL REFERENCES werkbon.offerte_regels(id),
  uren numeric(5,2) NOT NULL CHECK (uren >= 0),
  gemeld_op timestamptz NOT NULL DEFAULT now(),
  UNIQUE (werkbon_id, medewerker_id, offerte_regel_id)
);

GRANT SELECT, INSERT, UPDATE ON werkbon.uren TO authenticated;

ALTER TABLE werkbon.uren ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ingelogde medewerkers" ON werkbon.uren FOR SELECT
  USING (werkbon.huidige_rol() IS NOT NULL);
CREATE POLICY "uren registreren" ON werkbon.uren FOR INSERT
  WITH CHECK (werkbon.huidige_rol() IS NOT NULL);
CREATE POLICY "uren bijwerken" ON werkbon.uren FOR UPDATE
  USING (werkbon.huidige_rol() IS NOT NULL);
