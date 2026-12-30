-- Stap 4: meer-/minderwerk, directe uitvoering, blokkade.

-- "oorzaak" is alleen relevant voor soort "blokkade" (zie bouwopdracht §6.5),
-- vrij veld bij meerwerk/minderwerk.
ALTER TABLE werkbon.meldingen ADD COLUMN IF NOT EXISTS oorzaak text
  CHECK (oorzaak IN ('leverancier', 'onderaannemer', 'klant', 'anders'));

-- oorzaak ontbrak nog in de view (kolom bestond nog niet toen de view
-- oorspronkelijk werd gemaakt).
CREATE OR REPLACE VIEW werkbon.meldingen_view AS
SELECT
  id, project_id, soort, offerte_groep_id, omschrijving, hoeveelheid, eenheid, opdracht_door,
  klant_geinformeerd, directe_uitvoering, afrekening, handtekening_pad, status,
  teamleader_quotation_ref, gemeld_door, gemeld_op,
  CASE WHEN werkbon.huidige_rol() IN ('kantoor', 'admin') THEN prijs ELSE NULL END AS prijs,
  oorzaak
FROM werkbon.meldingen;

-- regie stond in migratie 0001 nog als dagdelen (net als aanwezigheid), maar
-- is in de praktijk altijd uren-afrekening -- bevestigd door Niels: dezelfde
-- precieze uren-registratie als bij offerteregels (zie werkbon.uren), niet
-- alleen heel/halve dag. Tabel is nog nooit gebruikt (stap 4 bestond nog
-- niet), dus veilig om te vervangen i.p.v. te migreren.
DROP TABLE IF EXISTS werkbon.regie;

CREATE TABLE werkbon.regie (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  melding_id uuid NOT NULL REFERENCES werkbon.meldingen(id) ON DELETE CASCADE,
  werkbon_id uuid NOT NULL REFERENCES werkbon.werkbonnen(id) ON DELETE CASCADE,
  medewerker_id uuid NOT NULL REFERENCES werkbon.medewerkers(id),
  uren numeric(5,2) NOT NULL CHECK (uren >= 0),
  gemeld_op timestamptz NOT NULL DEFAULT now(),
  UNIQUE (melding_id, werkbon_id, medewerker_id)
);

-- SELECT+INSERT+UPDATE+policies, zelfde patroon als werkbon.uren (migratie
-- 0003/0004) -- ditmaal GRANT en policy in één keer, die les hebben we al
-- eerder op de harde manier geleerd (werkbon_aanwezigheid, migratie 0004).
GRANT SELECT, INSERT, UPDATE ON werkbon.regie TO authenticated;
ALTER TABLE werkbon.regie ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ingelogde medewerkers" ON werkbon.regie FOR SELECT
  USING (werkbon.huidige_rol() IS NOT NULL);
CREATE POLICY "regie-uren registreren" ON werkbon.regie FOR INSERT
  WITH CHECK (werkbon.huidige_rol() IS NOT NULL);
CREATE POLICY "regie-uren bijwerken" ON werkbon.regie FOR UPDATE
  USING (werkbon.huidige_rol() IS NOT NULL);

-- statushistorie had tot nu toe alleen SELECT voor kantoor/admin -- maar
-- "veld" moet zelf een statusregel kunnen wegschrijven bij het aanmaken van
-- een melding (de acceptatie-eis "status in de historie staat" geldt voor
-- elke rol, niet alleen kantoor).
GRANT INSERT ON werkbon.statushistorie TO authenticated;
CREATE POLICY "statuswijziging vastleggen" ON werkbon.statushistorie FOR INSERT
  WITH CHECK (werkbon.huidige_rol() IS NOT NULL);
