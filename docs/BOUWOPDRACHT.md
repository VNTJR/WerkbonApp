# Bouwopdracht: Werkbon-app Verbouwgroep Noord — fase 1

Je bouwt de werkbon-app voor Verbouwgroep Noord, een bouw- en renovatiebedrijf in Groningen. De app is het derde onderdeel naast de bestaande **calculatietool** (voorkant) en het **dashboard** (nacalculatie). Alles draait op dezelfde **self-hosted Supabase** op de Hostinger VPS. Voertaal van de app en van je uitleg: **Nederlands**.

## 0. Werkwijze (lees dit eerst)

1. **Verken eerst, bouw daarna.** Bekijk de bestaande code van de calculatietool en het dashboard en het huidige Supabase-schema. Rapporteer: gebruikte stack, bestaande tabellen voor calculaties/projecten, hoe auth nu werkt.
2. **Gebruik dezelfde stack en conventies** als de bestaande apps. Introduceer geen nieuw framework zonder het te vragen.
3. **Maak per stap eerst een plan** en wacht op akkoord voordat je code schrijft.
4. **Raak bestaande tabellen niet aan zonder akkoord.** De database wordt gedeeld met de calculatietool en het dashboard. Nieuwe tabellen gaan via migraties; wijzigingen aan bestaande tabellen alleen na expliciet akkoord.
5. Werk in kleine stappen, commit per afgeronde stap, en sluit elke stap af met de acceptatiecriteria hieronder.
6. Twijfel je over een bedrijfsregel: **vraag het**, gok niet.

## 1. Waar het om draait

- **Geen urenadministratie.** Medewerkers verantwoorden geen 8 uur per dag. Er worden alleen **dagdelen per persoon per project** vastgelegd (hele of halve dag).
- **Het veld meldt voortgang op de posten van de offerte.** Er wordt **wekelijks gefactureerd wat is uitgevoerd en geleverd**, dus de voortgang per offerteregel is de basis voor de weekfactuur.
- **Meer- en minderwerk** wordt altijd vastgelegd, met status, foto en wie opdracht gaf. Regel: geen akkoord, geen meerwerk — behalve bij directe uitvoering met handtekening van de klant ter plekke.
- **Inkoop** wordt in het veld vastgelegd met documentnummer (bon/factuur/pakbon/PO/retour) en gekoppeld aan offerteregels, een groep, of "buiten offerte", zodat kantoor de factuur later kan matchen.
- **Het veld ziet nooit prijzen**: geen verkoopbedragen, geen kostprijzen, geen marges.

## 2. Bronnen van de gegevens

| Wat | Bron | Opmerking |
|---|---|---|
| Groepen en offerteregels (waarop gemeld wordt) | **Geaccepteerde Teamleader-offerte** | Dit is wat de klant tekende = het contract |
| Verkoopbedrag per offerteregel | Teamleader-offerte | Alleen zichtbaar voor kantoor/admin |
| Uren, aantallen, materialen, type regel | **Calculatietool** | Begroting voor het dashboard |
| Koppeling offerteregel ↔ calculatieregels | Opgeslagen bij het maken van de offerte | Eén offerteregel = één of meer calculatieregels |

**Structuur van de calculatie:** Ruimte → Fase → Deelproject → regels met Type (Medewerker, Eigen uren, Uitzendkracht, Inhuur, Materiaal, Materieel, Stelpost), Aantal, Eenheid, Ink.prijs, Verk.prijs.

**Groepskoppen in Teamleader** zijn het pad uit de calculatie, maar **niet altijd op hetzelfde niveau**: soms Ruimte - Fase (`Algemeen - Sloop en demontage`), soms Ruimte - Fase - Deelproject (`Algemeen - Installatie en elektra - Vloerverwarming`). Match daarom op prefix van het pad, en gebruik de opgeslagen regelkoppeling als die er is.

**Teamleader-koppeling via de API zit NIET in fase 1.** In fase 1 importeer je een project uit een JSON-bestand (zie §7). Later vult een n8n-workflow ("deal gewonnen" in Teamleader) precies dezelfde tabellen. Ontwerp de import dus als één functie die een gestructureerd object accepteert, zodat n8n die later kan aanroepen.

## 3. Soorten offerteregels

Elke offerteregel heeft een `regelsoort`. Die bepaalt hoe het veld meldt:

| Regelsoort | Voorbeeld | Veld meldt | Facturatie |
|---|---|---|---|
| `normaal` | Sloopwerk, elektrapunten, plafond | Voortgang 0 / 25 / 50 / 75 / 100% | % × bedrag − al gefactureerd |
| `verrekenpost` | Container per stuk, stucwerk per m² | Werkelijk aantal (standaard = begroot aantal) | Werkelijk aantal × eenheidsprijs |
| `stelpost` | Constructieberekening, staalbalk | Niets (toon "via inkoop") | Op werkelijke kosten uit gekoppelde inkoop |
| `opslag` | Projectbegeleiding en coördinatie | Niets, niet zichtbaar voor veld | Naar rato van de totale voortgang |

## 4. Rollen en beveiliging

- `veld` — uitvoerders. Ziet alleen actieve projecten, groepen, regels, hoeveelheden. Kan werkbonnen, meldingen en inkoop aanmaken. Ziet geen bedragen.
- `kantoor` — administrateur. Ziet alles, verwerkt meldingen, zet statussen, ziet bedragen.
- `admin` — Niels. Alles, plus medewerkers, kostprijzen en prijzen van meerwerk.

**Afscherming in de database, niet alleen in de interface.** Gebruik Row Level Security en aparte views/kolomrechten zodat een `veld`-gebruiker bedragen technisch niet kán opvragen. Schrijf hier een test voor.

## 5. Datamodel (voorstel — controleer tegen het bestaande schema en stel aanpassingen voor)

- `medewerkers`: id, naam, rol (veld/kantoor/admin), arbeidstype (medewerker / eigen_uren / uitzendkracht / inhuur / stage), dagkostprijs (alleen admin), actief, auth_user_id
- `projecten`: id, naam, adres, klantnaam, status (gepland/actief/opgeleverd), startdatum, teamleader_deal_id, teamleader_quotation_id, calculatie_ref, aanbetaling_bedrag
- `offerte_groepen`: id, project_id, pad, ruimte, fase, deelproject (nullable), volgorde
- `offerte_regels`: id, groep_id, omschrijving, regelsoort, verkoopbedrag (afgeschermd), begroot_aantal, eenheid, eenheidsprijs (afgeschermd), teamleader_line_ref, volgorde
- `begroting_regels`: **bevroren kopie** van de calculatieregels op het moment van akkoord: id, project_id, offerte_regel_id, ruimte, fase, deelproject, type, omschrijving, aantal, eenheid, ink_prijs, verk_prijs. Latere wijzigingen in de calculatietool veranderen deze begroting niet.
- `werkbonnen`: id, project_id, datum, ingediend_door, opmerking, status (nieuw/verwerkt). Eén werkbon per project per dag; een tweede inzending op dezelfde dag werkt de bestaande bij.
- `werkbon_aanwezigheid`: werkbon_id, medewerker_id, dagdeel (heel/half)
- `voortgang`: id, werkbon_id, offerte_regel_id, percentage (normaal) of werkelijk_aantal (verrekenpost), gemeld_op. Bewaar de historie; de actuele stand is de laatste melding.
- `meldingen`: id, project_id, soort (meerwerk/minderwerk/blokkade), offerte_groep_id (nullable = buiten offerte), omschrijving, hoeveelheid, eenheid, opdracht_door (klant/niels/uitvoerder), klant_geinformeerd, directe_uitvoering, afrekening (vaste_prijs/regie), handtekening_pad, prijs (afgeschermd), status, teamleader_quotation_ref, gemeld_door, gemeld_op
  - statussen meer/minderwerk: `gemeld` → `wacht_op_prijs` → `offerte_verstuurd` → `akkoord_klant` → `in_begroting` → `gefactureerd`; of `akkoord_ter_plekke` bij directe uitvoering; plus `vervallen`
  - statussen blokkade: `open` → `opgelost`
- `regie`: melding_id, werkbon_id, medewerker_id, dagdeel — dagdelen die specifiek op een regie-melding zijn besteed
- `leveranciers`: id, naam, actief
- `inkoop`: id, project_id, documentsoort (bon/factuur/pakbon/po/retour), leverancier_id, nummer, bedrag_excl (nullable), koppelsoort (regels/groep/buiten_offerte/melding), offerte_groep_id, melding_id, status (geregistreerd/factuur_gematcht/goedgekeurd/betaald), geregistreerd_door
- `inkoop_regels`: inkoop_id, offerte_regel_id
- `fotos`: id, project_id, werkbon_id / melding_id / inkoop_id, opslagpad (Supabase Storage)
- `facturatie`: id, project_id, offerte_regel_id (of melding_id), periode (week), bedrag, teamleader_invoice_ref, status (concept/verstuurd/betaald). In fase 1 handmatig gevuld door kantoor.
- `statushistorie`: entiteit, entiteit_id, van, naar, door, op — voor elke statuswijziging

## 6. Schermen

De ontwerpen zitten in de map `ontwerp/` (Design Component-bestanden: lees de HTML-opbouw, stijlen en teksten als referentie; de `{{…}}`- en `<sc-for>`-syntax hoef je niet over te nemen). Volg de huisstijl: donker `#1B1F24`, accent oranje `#C2410C`, achtergrond `#F4F3EF`, font Inter, knoppen minimaal 44 px hoog.

**Veld (mobiel, installeerbaar als webapp/PWA):**
1. **Projectkeuze** — actieve projecten.
2. **Werkbon** (`Main.dc.html`) — datum, wie was er (per persoon: hele/halve dag), voortgang per groep (uitklapbaar naar de regels; normaal = 0–100%, verrekenpost = aantal, stelpost = alleen tonen), foto's, opmerking, knoppen naar meerwerk en inkoop, "Werkbon versturen".
3. **Meer-/minderwerk** (`Meerwerk.dc.html`) — meer/minder, groep of "buiten offerte", omschrijving, hoeveelheid + eenheid, wie gaf opdracht, klant geïnformeerd, foto. **Toevoegen t.o.v. ontwerp:** schakelaar "Direct uitvoeren" → keuze vaste prijs / regie → handtekening van de klant op het scherm (opslaan als afbeelding) → status `akkoord_ter_plekke`. Onderaan eerdere meldingen met status.
4. **Inkoop** (`Inkoop.dc.html`) — documentsoort (incl. **retour**), leverancier **uit lijst**, nummer, bedrag optioneel, foto, koppelen aan regels / groep / buiten offerte / een meerwerkmelding.
5. **Blokkade melden** — korte melding: oorzaak (leverancier/onderaannemer/klant/anders) en gevolg.

Concepten (een half ingevulde werkbon) worden lokaal bewaard, zodat er niets verloren gaat bij slecht bereik. Volledig offline werken is voor later, maar houd er in de opzet rekening mee.

**Kantoor (desktop):**
6. **Inbox** (`Kantoor.dc.html`) — alles wat binnenkomt, filter op soort en project, detailpaneel met velden, foto's, statusverloop en één knop voor de volgende actie, plus "Markeer als verwerkt".
7. **Te factureren deze week** — per project per offerteregel: actuele voortgang, bedrag, al gefactureerd, nu te factureren (volgens §3). Kantoor zet regels op "gefactureerd" nadat de factuur in Teamleader is gemaakt. Houd rekening met de aanbetaling, die met de laatste factuur wordt verrekend.

Projectbewaking (`Dashboard.dc.html`) is **fase 2** en komt in het bestaande dashboard. Zorg dat het datamodel het mogelijk maakt: begrote uren per groep (uit `begroting_regels`) tegen dagdelen × 8 uur, materiaal begroot tegen inkoop.

## 7. Testproject: Prins Bernhardlaan 5

Gebruik dit project om alles te testen:
- `testdata/calculatie_prins_bernhardlaan.csv` — export uit de calculatietool (puntkomma-gescheiden, decimaalpunt).
- `testdata/offerte_prins_bernhardlaan.json` — de geaccepteerde offerte als groepen en regels, met per offerteregel de regelsoort, het bedrag en de bijbehorende calculatieregels (`csv_regels` = regelnummers in het CSV-bestand, kopregel = 1).

Schrijf een importfunctie die beide inleest en het project, de groepen, de offerteregels en de bevroren begroting aanmaakt. Controleer bij de import:
- de som van de offerteregels = het totaal van de offerte (€ 25.752,59 excl. btw);
- per offerteregel: de som van de verkooptotalen van de gekoppelde calculatieregels = het bedrag van de offerteregel (behalve `opslag`);
- elke calculatieregel is aan precies één offerteregel gekoppeld.

Rapporteer afwijkingen, stop niet stil.

**Let op, bekende onvolkomenheden in de calculatie** (niet zelf corrigeren, wel melden in de import):
- Arbeidsregels (Type Medewerker) staan op eenheid `st` in plaats van `uur`. Behandel bij arbeidstypes het aantal als uren.
- Sommige materiaalregels bevatten ook arbeid ("inclusief werkzaamheden", diamantboring).
- Onderaanneming (vloerverwarming EcoTherm, stucwerk) staat als Type Materiaal.

## 8. Bouwvolgorde en acceptatiecriteria

1. **Verkenning** — rapport over stack, schema, auth. *Klaar als:* ik weet wat er is en jouw voorstel voor het datamodel ligt er.
2. **Datamodel + RLS + import** — migraties, rollen, importfunctie, testproject geïmporteerd. *Klaar als:* Prins Bernhardlaan 5 staat in de database met 11 groepen, 26 offerteregels en alle controles uit §7 groen; een test bewijst dat een `veld`-gebruiker geen bedragen kan opvragen.
3. **Werkbon** — projectkeuze, aanwezigheid, voortgang, foto's, opmerking, versturen. *Klaar als:* een werkbon op de telefoon binnen 5 minuten in te vullen is en de voortgang per regel correct wordt opgeslagen.
4. **Meer-/minderwerk + directe uitvoering + blokkade.** *Klaar als:* een melding met foto en handtekening wordt opgeslagen en de status in de historie staat.
5. **Inkoop.** *Klaar als:* een bon met foto aan twee offerteregels kan worden gekoppeld.
6. **Kantoor-inbox.** *Klaar als:* kantoor elke melding ziet, kan filteren, de status kan doorzetten en kan markeren als verwerkt.
7. **Te factureren deze week.** *Klaar als:* voor het testproject het te factureren bedrag per regel klopt voor normaal, verrekenpost en stelpost.

Na stap 3 gaat de app een week de praktijk in op één project. Bouw stap 4 t/m 7 pas daarna, met de feedback uit die week.

## 9. Niet doen in fase 1

- Geen Teamleader-API en geen n8n-workflows (wel voorbereiden: importfunctie en statusvelden).
- Nooit iets automatisch naar de klant sturen.
- Geen uren per taak of per uur registreren.
- Geen prijzen of marges tonen aan de rol `veld`.
