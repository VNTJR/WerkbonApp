-- Fase 4, correctie: een post uitsluiten ("uren niet volledig geregistreerd")
-- moet kunnen zonder eerst gedwongen een soort werk te kiezen -- soort_werk_id
-- wordt dus optioneel. Additief: verwijdert alleen een NOT NULL-eis, geen
-- kolom of waarde verdwijnt.
ALTER TABLE werkbon.offerte_regel_naslag ALTER COLUMN soort_werk_id DROP NOT NULL;

NOTIFY pgrst, 'reload schema';
