# Plan: automatische import via Teamleader-API + n8n

Doel: een gewonnen deal in Teamleader importeert zichzelf in `werkbon` (project,
offerte_groepen, offerte_regels, begroting_regels) — zonder handmatige CSV/JSON
zoals nu bij het testproject. De importfunctie zelf (`lib/import/importeerOfferteProject.ts`)
is hier al voor gebouwd: hij accepteert een los, gestructureerd object. Dit plan
gaat over de twee ontbrekende stukken: (1) een HTTP-ingang die n8n kan
aanroepen, en (2) de n8n-workflow die Teamleader + Calculatie VBG uitleest en
tot dat object verwerkt.

## 0. Eerst uitzoeken (niet gokken — zelfde principe als de hoofdopdracht)

Drie dingen moeten vaststaan vóór je gaat bouwen:

1. **Welk Teamleader-webhook-event is "deal gewonnen"?** Teamleader's Webhooks
   API levert deal-events (zoals `deal.updated` / `deal.phase_updated`) — check
   in de Teamleader-ontwikkelaarsdocumentatie het exacte event-type en of de
   payload de nieuwe status/fase direct meestuurt, of dat je na ontvangst zelf
   `deals.info` moet aanroepen om de status te bevestigen.
2. **Hoe vind je de bijbehorende Calculatie VBG-calculatie bij een Teamleader-
   deal?** Calculatie VBG's `Project`-type heeft op dit moment geen
   Teamleader-koppeling (geen `teamleaderDealId` oid.). Check eerst de
   bestaande n8n-workflow die "Maak Teamleader offerte" verwerkt
   (Calculatie VBG → n8n → Teamleader, zie `offerteWebhook.ts`): komt daar een
   Teamleader-ID terug die ooit wordt teruggeschreven naar de calculatie? Zo
   niet, moet dat erbij (kleine wijziging in Calculatie VBG — wel eerst
   expliciet afstemmen, dat is een ANDERE app).
3. **Zit de bestaande Teamleader-koppeling (OAuth-tokens) al in dezelfde
   n8n-instantie** (de `n8n-n8xp-n8n-1`-container op de VPS, nu gebruikt voor
   de Calculatie VBG → Teamleader-offerteflow)? Zo ja: hergebruik die
   credential, geen nieuwe Teamleader-app nodig.
4. **Welk calculatie-Type bepaalt "arbeid" (toon voortgang in het veld)?**
   Ontdekt tijdens het testen van stap 3 (Prins Bernhardlaan). De
   oorspronkelijke bouwopdracht noemde Types ("Eigen uren", "Uitzendkracht")
   die niet overeenkomen met wat Calculatie VBG echt heeft
   (`src/lib/types.ts`, `LineType`/`LINE_TYPE_LABELS`) -- de echte lijst is:
   Materiaal, Arbeid (oud, legacy), **Medewerker**, **Inhuur**,
   **Ondernemersloon**, Materieel, **Onderaannemer**, Stelpost, Overig. De vet
   gedrukte vier (+ het legacy "Arbeid (oud)") tellen nu als arbeid in
   `importeerOfferteProject.ts`. Onderaannemer bestond al maar werd bij dit
   testproject niet gebruikt (vandaar dat vloerverwarming/stucwerk
   abusievelijk op "Materiaal" stonden). Daarnaast bestaan er **totaalposten**
   die arbeid én materiaal in één prijs bundelen (vloerverwarming, meterkasten,
   aanvoer/retourleiding) — daar is nog geen passend Type voor. Niels: "daar
   moet nog een post voor worden bedacht." Te beslissen vóór de n8n-mapping
   wordt gebouwd (stap 2d hieronder):
   - Nieuw calculatie-Type toevoegen in Calculatie VBG voor deze totaalposten
     (naam nog te kiezen, bv. "Totaalpost")?
   - Blijft de huidige `arbeid`-kolom op `offerte_regels` een simpele boolean,
     of wordt dit een expliciete koppeling naar de calculatie-Types die een
     offerteregel bevat (robuuster, maar iets meer werk)?

## 1. Nieuwe API-route in werkbon-app

`app/api/import-offerte/route.ts` — POST, wrapt `importeerOfferteProject` met
de service-role-client (`lib/supabase/admin.ts`). Beveiliging: een gedeeld
secret in een custom header (zelfde patroon als `KLIPPA_WEBHOOK_SECRET` bij
het dashboard), want dit endpoint mag niet door iedereen aan te roepen zijn.

**Idempotentie — nieuw, bestaat nog niet:** de huidige importfunctie maakt
altijd een nieuw project aan. Voor automatisch gebruik moet de route eerst
checken of er al een `projecten`-rij met dit `teamleader_deal_id` bestaat:
- Bestaat hij nog niet → gewoon importeren.
- Bestaat hij al → **beslissing nodig**: negeren (tweede trigger door een
  Teamleader-webhook-retry), of bijwerken (als de offerte na "gewonnen" nog
  wijzigt)? Waarschijnlijk: negeren, met een duidelijke responsemelding --
  bespreken voor je dit bouwt.

*Klaar als:* de route vanaf Postman/curl met het testproject-object
(hergebruik de output van `scripts/importeer-testproject.ts`'s omzetting)
hetzelfde resultaat oplevert als het huidige testscript, en een tweede
aanroep met dezelfde `teamleader_deal_id` niet dupliceert.

## 2. n8n-workflow

a. **Trigger**: Teamleader-webhook-node (of een schedule-poll als een directe
   trigger niet granulair genoeg blijkt) voor "deal gewonnen" (zie punt 0.1).
b. **Teamleader ophalen**: `deals.info` voor de deal, dan **alle** offertes via
   `quotations.list` met een hoge page-size en **zelf filteren op `deal.id`**
   — `filter.deal_id` wordt door Teamleader genegeerd (zelfde bug die we in
   het VerbouwgroepNoord-dashboard tegenkwamen, zie `dashboard/api/tl-sync.js`
   commit `abf8349`). Niet opnieuw tegen die muur lopen.
c. **Calculatie VBG ophalen**: de calculatie bij dit project (rechtstreeks via
   Supabase REST op `calculatie_vbg.projects`, met de koppeling uit stap 0.2).
d. **Mapping (Function/Code-node)**: bouw het `ImportInput`-object:
   - Groepen = Teamleader-offertegroepen, pad-structuur zoals de hoofdopdracht
     beschrijft (Ruimte - Fase - Deelproject, prefix-matchen).
   - Begroting per offerteregel: calculatieregels met dezelfde
     `samenvoegGroep` (bestaat al in Calculatie VBG, gebouwd voor precies dit
     doel: meerdere calculatieregels bundelen tot één offerteregel) horen bij
     dezelfde offerteregel; regels zonder `samenvoegGroep` zijn 1-op-1.
   - Dit vervangt de `csv_regels`-aanpak van het testscript volledig — hier
     zijn geen losse CSV-regelnummers, de koppeling loopt via `samenvoegGroep`
     en padprefix.
e. **HTTP Request-node**: POST naar `/api/import-offerte` met het gebouwde
   object en het gedeelde secret.
f. **Foutafhandeling**: als het importrapport afwijkingen bevat (zelfde drie
   controles als §7 van de hoofdopdracht), stuur een melding naar kantoor
   (Slack/e-mail) in plaats van dit stilzwijgend te laten gebeuren.

## 3. Testen

Gebruik een **nieuwe** testdeal (niet Prins Bernhardlaan — die blijft het
handmatige referentieproject) om de hele keten door te lopen: Teamleader →
n8n → import-API → `werkbon`-schema. Herhaal daarna dezelfde drie controles
uit §7 van de hoofdopdracht op het automatisch geïmporteerde resultaat.

## 4. Wat hierna nog hetzelfde blijft

Medewerker-accounts aanmaken blijft handmatig door Niels (geen wijziging).
Fase-2-projectbewaking (in het bestaande dashboard) is hier niet van
afhankelijk en kan los opgepakt worden.
