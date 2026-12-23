# Aannames en beslissingen

- **Eigen schema `werkbon`**, zelfde self-hosted Postgres als `calculatie_vbg`/`workout`. Geen gedeelde tabellen met de andere twee apps; het VerbouwgroepNoord-dashboard (nog op de oude cloud-Supabase) wordt niet aangeraakt.
- **Rolafscherming van bedragen**: basistabellen `offerte_regels`, `medewerkers`, `meldingen`, `begroting_regels` zijn niet rechtstreeks leesbaar voor `authenticated` — alleen via een `_view`-variant die de bedragkolommen conditioneel op `NULL` zet voor wie geen `kantoor`/`admin` is. Bewezen met `tests/rls-veld.test.ts`.
- **`offerte_groepen.fase` is nullable** geworden: het testproject bevat een pad van één segment ("Overig"), terwijl de bouwopdracht uitgaat van minimaal "Ruimte - Fase". Bij een pad zonder koppelteken wordt het hele pad als `ruimte` gebruikt en blijft `fase` leeg.
- **`begroting_regels.csv_regel`** is een extra, niet in §5 genoemd veld: puur voor traceerbaarheid naar de bronregel in de import-CSV (en voor de dekkingscontrole in het testimport-script). Blijft `NULL` bij een latere n8n-import.
- **Medewerkeraccounts**: Niels maakt deze zelf aan in Supabase Studio (e-mail + wachtwoord), geen uitnodigingsflow in fase 1.
- **Importfunctie** (`lib/import/importeerOfferteProject.ts`) accepteert een generiek gestructureerd object los van de bron (CSV+JSON nu, calculatietool-data + Teamleader-API via n8n later) — de CSV/JSON-specifieke parsing zit uitsluitend in `scripts/importeer-testproject.ts`.
