# Werkbon-app

Werkbon-app voor VerbouwgroepNoord (fase 1). Zie `docs/BOUWOPDRACHT.md` voor de volledige specificatie.

## Stack

Next.js (App Router) + TypeScript + Tailwind, zelfde conventies als de calculatietool. Eigen Supabase-schema `werkbon` op de bestaande self-hosted Postgres (zelfde server als `calculatie_vbg`/`workout`, losse database-schema's, geen gedeelde tabellen).

## Ontwikkelen

```bash
npm install
cp .env.example .env   # vul aan met de werkbon-schema-credentials
npm run dev
```

## Database

Migraties staan in `supabase/migrations/`. Toepassen gebeurt (net als bij de andere self-hosted apps) handmatig via `psql` op de VPS, plus een `PGRST_DB_SCHEMAS`-update en herstart van de `rest`-service.

## Testproject importeren

```bash
npm run importeer:testproject
```

Leest `docs/testdata/calculatie_prins_bernhardlaan.csv` + `offerte_prins_bernhardlaan.json`, importeert project "Prins Bernhardlaan 5" en rapporteert de §7-controles uit de bouwopdracht.

## Tests

```bash
npm run test
```

Bevat o.a. een RLS-bewijstest (`tests/rls-veld.test.ts`) die aantoont dat een gebruiker met rol "veld" geen bedragen kan opvragen, ook niet via een directe query op de basistabel.
