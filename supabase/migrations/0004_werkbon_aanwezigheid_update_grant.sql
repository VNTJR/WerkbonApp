-- werkbon_aanwezigheid werd omgezet naar upsert (race-safe i.p.v. delete+insert,
-- zie actions.ts) maar had alleen SELECT+INSERT voor "authenticated" -- een
-- upsert vereist ook UPDATE (voor het geval de rij al bestaat), anders faalt
-- hij met "permission denied", ongeacht of er daadwerkelijk een conflict is.
GRANT UPDATE ON werkbon.werkbon_aanwezigheid TO authenticated;

-- Er was ook nooit een RLS-policy voor UPDATE op deze tabel (alleen SELECT/
-- INSERT) -- zonder policy wordt een UPDATE (het conflict-pad van de upsert)
-- impliciet geweigerd, ook met het GRANT hierboven.
CREATE POLICY "aanwezigheid bijwerken" ON werkbon.werkbon_aanwezigheid FOR UPDATE
  USING (werkbon.huidige_rol() IS NOT NULL);
