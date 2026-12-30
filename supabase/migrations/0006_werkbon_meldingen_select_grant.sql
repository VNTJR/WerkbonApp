-- Een insert met .select('id') (om de nieuwe rij-id terug te krijgen) vereist
-- SELECT-recht op de tabel, ook al vraag je maar één kolom op -- "authenticated"
-- had hier bewust geen SELECT op (om prijs af te schermen via
-- meldingen_view), maar dat blokkeerde dus ook een simpele insert-met-
-- teruglezen. Kolom-niveau GRANT lost dit precies op: alles behalve prijs.
GRANT SELECT (
  id, project_id, soort, offerte_groep_id, omschrijving, hoeveelheid, eenheid,
  opdracht_door, klant_geinformeerd, directe_uitvoering, afrekening,
  handtekening_pad, oorzaak, status, teamleader_quotation_ref, gemeld_door, gemeld_op
) ON werkbon.meldingen TO authenticated;
