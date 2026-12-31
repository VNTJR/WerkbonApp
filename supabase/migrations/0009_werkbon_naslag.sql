-- Fase 4: naslag voor calculatie. Kantoor/admin-only, net als begroting en
-- offerte_regels zelf -- geen enkele rol "veld" hoeft hier iets mee te doen.

CREATE TABLE IF NOT EXISTS werkbon.soorten_werk (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  naam text NOT NULL UNIQUE,
  volgorde int NOT NULL DEFAULT 0,
  actief boolean NOT NULL DEFAULT true
);

INSERT INTO werkbon.soorten_werk (naam, volgorde) VALUES
  ('Sloop', 1), ('Grondwerk', 2), ('Fundering', 3), ('Constructie', 4),
  ('HSB', 5), ('Kozijnen', 6), ('Dak', 7), ('Gevel', 8),
  ('Plafond en wanden', 9), ('Stucwerk', 10), ('Tegelwerk', 11), ('Elektra', 12),
  ('Water en riool', 13), ('Vloerverwarming', 14), ('Sanitair', 15), ('Afbouw', 16), ('Overig', 17)
ON CONFLICT (naam) DO NOTHING;

-- Eén rij per offertepost die kantoor heeft vastgelegd. Bestaat de rij niet,
-- dan is de post nog niet gekoppeld (geen apart "voorstel"-veld nodig --
-- voorstellen zijn puur client-side, pas bij bevestigen wordt dit opgeslagen).
CREATE TABLE IF NOT EXISTS werkbon.offerte_regel_naslag (
  offerte_regel_id uuid PRIMARY KEY REFERENCES werkbon.offerte_regels(id) ON DELETE CASCADE,
  soort_werk_id uuid NOT NULL REFERENCES werkbon.soorten_werk(id),
  hoeveelheid numeric(10,2),
  eenheid text CHECK (eenheid IN ('m²', 'm¹', 'stuk')),
  uitgesloten boolean NOT NULL DEFAULT false,
  uitsluit_reden text,
  vastgelegd_door uuid REFERENCES werkbon.medewerkers(id),
  vastgelegd_op timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON werkbon.soorten_werk TO authenticated;
GRANT SELECT, INSERT, UPDATE ON werkbon.offerte_regel_naslag TO authenticated;

ALTER TABLE werkbon.soorten_werk ENABLE ROW LEVEL SECURITY;
ALTER TABLE werkbon.offerte_regel_naslag ENABLE ROW LEVEL SECURITY;

CREATE POLICY "kantoor en admin" ON werkbon.soorten_werk FOR SELECT
  USING (werkbon.huidige_rol() IN ('kantoor', 'admin'));

CREATE POLICY "kantoor en admin" ON werkbon.offerte_regel_naslag FOR SELECT
  USING (werkbon.huidige_rol() IN ('kantoor', 'admin'));
CREATE POLICY "kantoor en admin koppelen" ON werkbon.offerte_regel_naslag FOR INSERT
  WITH CHECK (werkbon.huidige_rol() IN ('kantoor', 'admin'));
CREATE POLICY "kantoor en admin bijwerken" ON werkbon.offerte_regel_naslag FOR UPDATE
  USING (werkbon.huidige_rol() IN ('kantoor', 'admin'));

NOTIFY pgrst, 'reload schema';
