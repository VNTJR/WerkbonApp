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
2. ~~Hoe vind je de bijbehorende Calculatie VBG-calculatie bij een Teamleader-
   deal?~~ **Calculatie VBG-kant opgelost (30-12-2026, commit `3bf3d22`).**
   `Project` heeft nu `teamleaderDealId`/`teamleaderQuotationId`
   (`src/lib/types.ts`), en `app/api/n8n/offerte/route.ts` relayt de JSON-body
   die de bestaande "Maak Teamleader offerte"-n8n-flow teruggeeft naar de
   calculatiepagina, die het daar opslaat op het project. **Contract**: die
   n8n-flow moet in zijn HTTP-responsenode exact
   `{ "teamleader_deal_id": "...", "teamleader_quotation_id": "..." }`
   (snake_case) teruggeven — dat stuk moet nog in de bestaande n8n-flow
   gebouwd worden (zie de Claude Desktop-prompt). Zonder die aanpassing blijft
   `teamleaderDealId` leeg en kan de nieuwe "deal gewonnen"-workflow (§2) de
   calculatie niet vinden.
3. **Zit de bestaande Teamleader-koppeling (OAuth-tokens) al in dezelfde
   n8n-instantie** (de `n8n-n8xp-n8n-1`-container op de VPS, nu gebruikt voor
   de Calculatie VBG → Teamleader-offerteflow)? Zo ja: hergebruik die
   credential, geen nieuwe Teamleader-app nodig.
4. ~~Welk calculatie-Type bepaalt "arbeid"?~~ **Opgelost (26-12-2026).**
   Ontdekt tijdens het testen van stap 3 (Prins Bernhardlaan): de
   oorspronkelijke bouwopdracht noemde Types die niet bestonden in Calculatie
   VBG. Niels heeft de typelijst in Calculatie VBG aangepast
   (`src/lib/types.ts`, commit `d7f527c`):
   - **Nieuw**: `settlement` (Verrekenpost) en `bundle` (Verzamelpost --
     arbeid+materiaal in één prijs, bv. vloerverwarming, meterkasten,
     aanvoer/retourleiding).
   - **Vervallen als keuze voor nieuwe regels** (blijven bestaan voor oude
     data): `labor_hired` (Inhuur -- nog 2 regels in project Snip 99) en
     `labor_owner` (Ondernemersloon -- ongebruikt).
   - Definitieve arbeid-set in werkbon (`importeerOfferteProject.ts`):
     **Medewerker, Onderaannemer, Verrekenpost, Verzamelpost** (+ legacy
     "Arbeid (oud)" uit voorzorg).
   `arbeid` op `offerte_regels` blijft een simpele boolean (niet een expliciete
   koppeling naar calculatie-Types) -- voldoende gebleken.

## 1. Nieuwe API-route in werkbon-app — **Klaar (30-12-2026)**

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

Gebouwd en lokaal getest: `app/api/import-offerte/route.ts`
(secret-header-auth via `IMPORT_OFFERTE_SECRET`, idempotentie op
`teamleader_deal_id`). **Nog niet gedaan**: `IMPORT_OFFERTE_SECRET` staat nog
niet in Vercel-productie (alleen lokaal `.env`) — moet erbij voor de
n8n-workflow er live tegenaan kan praten.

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
