# Admin console Phase 2 (plant data) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A read-only plant section in the admin console: the live catalogue (all statuses) and what gardeners grow.

**Architecture:** The catalogue module gains a reader that loads every catalogue row and checks each on its own with the existing schemas. The admin module maps that inventory to list/detail views and builds the growing overview from a repository read plus plant-ledger's `SpeciesResolver`. The `admin/` site adds a Plants section (catalogue tabs, entry pages, growing screen).

**Tech Stack:** NestJS + Prisma + zod (backend); React 19, TanStack Query, react-router, zod, Vitest + MSW (admin site).

**Spec:** `docs/superpowers/specs/2026-12-08-admin-console-plants-design.md` (Phase 1: `docs/superpowers/specs/2026-12-07-admin-console-design.md`)

## Global Constraints

- `docs/coding-principles.md` and its §8 checklist, test-first; modules import siblings only through their `index.ts`.
- Read-only: no writes, no migration, no catalogue push, no audit entries.
- Reads Neon only; never `CATALOGUE_SEED` or `CARE_PENDING` from the seed files.
- All routes under `/api/v1/admin`, `AuthGuard(ADMIN_JWT)`, paginated lists via `PaginationQueryDto`/`toPage` (page_size default 20, max 100), `{success,data,pagination}` envelope.
- Overview shows counts only: never a gardener's id, name or email.
- Admin site: English only, no imports from `web/`, zod-check every response.

## Review Focus

1. A catalogue row that fails its schema (bad draft) lists as unreadable and its page shows the problem; the rest of the list still loads. → Task 1 (unit) and Task 2 (e2e).
2. Search matches the name, an alias or the Hindi name, any letter case, part of the text; `%`/`_` are plain text (in-memory filter, no SQL). → Task 2.
3. A fruit type with no tree-care row, and one whose tree care is a draft, both show "Care not reviewed yet" on the page and count under "Care not reviewed yet" in the overview. → Tasks 2 and 3.
4. Gardeners' plants with no district, and ended plants: no district → counted under "All" only; ended → never counted. → Task 3.
5. Unknown kind or key → 404 `CATALOGUE_ENTRY_NOT_FOUND`, not 500; the entry page says "No such catalogue entry". → Tasks 2 and 5.

---

### Task 1: Catalogue reader (all statuses, checked one by one)

**Files:**
- Create: `backend/src/modules/catalogue/domain/entry-check.ts`, `backend/src/modules/catalogue/catalogue-reader.ts`
- Modify: `backend/src/modules/catalogue/catalogue.module.ts` (provide + export `CatalogueReader`), `backend/src/modules/catalogue/index.ts` (export reader and types)
- Test: `backend/src/modules/catalogue/domain/entry-check.spec.ts`, `backend/src/modules/catalogue/catalogue-reader.spec.ts`

**Interfaces:**
- Produces:
  - `type CheckedEntry<T> = { key: string; status: CatalogueStatus; value: T | null; problems: string[] }`
  - `checkEntries<T>(rows: unknown[], schema: z.ZodType<T>, keyOf: (row: Record<string, unknown>) => string): CheckedEntry<T>[]` — keeps input order; `problems` are zod issues as `"<path>: <message>"`; `status` read from the row (default `'DRAFT'` if missing/invalid).
  - `interface CatalogueInventory { version: number; crops: CheckedEntry<CropSeed>[]; methods: CheckedEntry<MethodSeed>[]; careSteps: CheckedEntry<CareStepSeed>[]; fruitTypes: CheckedEntry<FruitTypeSeed>[]; fruitPlants: CheckedEntry<FruitPlantSeed>[]; perennialFlowers: CheckedEntry<PerennialFlowerSeed>[]; treeCare: CheckedEntry<TreeCareSeed>[]; seasonGuide: CheckedEntry<SeasonGuideSeed>[]; advice: CheckedEntry<AdviceSeed>[] }`
  - `@Injectable() class CatalogueReader { inventory(): Promise<CatalogueInventory> }` — `repo.version()` + `repo.loadSeed(['DRAFT','APPROVED','RETIRED'])`, each table through `checkEntries` with its existing schema (`cropSeedSchema`, `methodSeedSchema`, `careStepSeedSchema`, `fruitTypeSeedSchema`, `fruitPlantSeedSchema`, `perennialFlowerSeedSchema`, `treeCareSeedSchema`, `seasonGuideSeedSchema`, `adviceSeedSchema`). Keys: crops `id`, tree care `family`, season guide `region`, the rest `key` (perennial flowers `family`).

- [ ] **Step 1: Write failing tests.** `entry-check.spec.ts`: a valid and an invalid row against a small zod schema → order kept, valid has `value` and `problems: []`, invalid has `value: null` and a problem naming the field path; status read from the row. `catalogue-reader.spec.ts` (repo stubbed): returns the version; a crop row missing `windows` comes back with `value: null` and a problem mentioning `windows`, its neighbours valid; `loadSeed` called with all three statuses.
- [ ] **Step 2: Run** `cd backend && npx jest src/modules/catalogue/domain/entry-check.spec.ts src/modules/catalogue/catalogue-reader.spec.ts` — Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** as in Interfaces; export the schemas `checkEntries` needs from where they live (no copies).
- [ ] **Step 4: Run** the same, then `npx jest src/modules/catalogue` and `npx tsc --noEmit` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(catalogue): reader that checks every entry on its own`.

### Task 2: Admin catalogue routes

**Files:**
- Create: `backend/src/modules/admin/admin-catalogue.service.ts`, `backend/src/modules/admin/views/admin-catalogue.view.ts`, `backend/src/modules/admin/dto/catalogue-query.dto.ts`, `backend/src/modules/admin/catalogue-kinds.ts`
- Modify: `admin.controller.ts` (add `AdminCatalogueController`, `admin/catalogue`), `admin.module.ts` (import `CatalogueModule`), `backend/src/common/errors` only if a `NotFoundError` base is needed (reuse the existing one)
- Test: `backend/test/e2e/admin-catalogue.e2e-spec.ts`

**Interfaces:**
- Consumes: `CatalogueReader.inventory()` (Task 1).
- Produces (JSON, snake_case):
  - `CATALOGUE_KINDS = ['crops','flowers','fruit-types','perennial-flowers','season-guide','advice'] as const`; `crops` = crop rows with `kind CROP`, `flowers` = `kind FLOWER`.
  - `GET /admin/catalogue` → `{ version: number, counts: { DRAFT: number, APPROVED: number, RETIRED: number } }` (over the six kinds' entries plus fruit plants, tree care, methods, care steps).
  - `GET /admin/catalogue/:kind?q=&status=&page=` → paginated `AdminCatalogueRow { key, name, hindi_name: string|null, family: string|null, journey: 'NURSERY'|'DIRECT'|'PLANT'|null, status, readable: boolean }`. Name: crop/flower `name`, fruit type its plain add-tree entry's `display_name` (else key), perennial flower `name`, season guide region, advice key. Hindi: crop/flower/perennial `hi.name`, fruit type plain entry `hi.display_name`, else null. Journey: the crop's method's journey. Unreadable rows: `name = key`, others null, `readable: false`. Search over name, aliases (crop `aliases`, fruit type `match_aliases`, perennial `aliases`) and Hindi name, case-insensitive substring. `status` filter `IsIn` the three statuses.
  - `GET /admin/catalogue/:kind/:key` → `{ key, kind, status, readable: true, entry }` or `{ key, kind, status, readable: false, problems: string[] }`. `entry` per kind:
    - crops/flowers: the crop seed fields (no `status`) plus `method: { key, journey, label, short, material }` and `care` steps each with `{ key, after, days, title, label_title }` from care-step wording.
    - fruit-types: `{ type: FruitTypeSeed minus status, varieties: [{ key, display_name, variety, hindi_name, regions, status }], care: FamilyCare & { status } | null, care_reviewed: boolean }` (`care_reviewed` = an APPROVED tree-care row exists).
    - perennial-flowers, season-guide, advice: the seed minus `status`.
  - Unknown kind or key → 404 `CATALOGUE_ENTRY_NOT_FOUND`.

- [ ] **Step 1: Write failing e2e tests** against the test DB's real catalogue (tables are not reset by `resetDb`; any row a test inserts uses key prefix `zz_admin_test` and is deleted in `afterEach`):
  - summary has a positive version and counts with `APPROVED > 0`.
  - `crops` lists 20 a page, every row `readable: true`, includes `tomato` with `journey: 'NURSERY'`; `flowers` lists only seasonal flowers; `q=TAMATAR`-style Hindi or alias search finds tomato (use a real alias from the seed); `q='%'` finds nothing; `status=DRAFT` with an inserted draft crop finds only it.
  - an inserted DRAFT crop with `data: {}` lists `readable: false` and its detail returns `problems` naming `windows`; the list still returns the other crops (Review Focus 1).
  - `crops/tomato` detail has `entry.windows.PLAINS`, `entry.method.journey`, and care steps with titles.
  - `fruit-types/mango` has varieties and `care_reviewed: true`; a fruit type with no tree care (from the DB, e.g. one in the live pending set, found by query not by `CARE_PENDING`) has `care: null, care_reviewed: false`; an inserted DRAFT tree-care row for a test fruit type gives `care_reviewed: false` (Review Focus 3).
  - `perennial-flowers`, `season-guide`, `advice` each list and open one entry.
  - `bogus` kind and `crops/zz_none` → 404 `CATALOGUE_ENTRY_NOT_FOUND` (Review Focus 5); app user token → 401.
- [ ] **Step 2: Run** `npx jest --config test/jest-e2e.json test/e2e/admin-catalogue` — Expected: FAIL (404 on every route).
- [ ] **Step 3: Implement** service (filter, search, page in memory, find entry), one mapper per response in `admin-catalogue.view.ts`, DTO (`q` max 100, `status` IsIn), controller routes in the order summary, list, detail.
- [ ] **Step 4: Run** the e2e file, `npx jest src/modules/admin`, `npx tsc --noEmit`, `npm run lint` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): read the plant catalogue`.

### Task 3: What gardeners grow

**Files:**
- Create: `backend/src/modules/admin/admin-plants.service.ts`, `backend/src/modules/admin/views/admin-plants.view.ts`, `backend/src/modules/admin/dto/plants-overview.dto.ts`
- Modify: `admin-insights.repository.ts` (add `growingPlants`, `plantDistricts`), `admin.controller.ts` (`AdminPlantsController`, `admin/plants`), `admin.module.ts` (import `PlantLedgerModule`), `backend/src/modules/plant-ledger/index.ts` (export `SpeciesResolver` as a value if the service needs `instanceof`; else keep type export)
- Test: `backend/test/e2e/admin-plants.e2e-spec.ts`

**Interfaces:**
- Consumes: `SpeciesNormalizationService.resolver()` → `SpeciesResolver.family({ name, record_kind, species, variety })` (plant-ledger index); `CatalogueStore.snapshot()` for crop names; `CatalogueReader.inventory()` (drafts, tree care status).
- Produces:
  - `AdminInsightsRepository.growingPlants(district?: string): Promise<Array<{ user_id: string; record_kind: 'TREE'|'FLOWER'|'CROP'; crop_id: string|null; name: string; species: string; variety: string|null }>>` — `ended_at IS NULL`, the owner not deleted; `district` compared case-insensitively to `users.district`.
  - `AdminInsightsRepository.plantDistricts(): Promise<string[]>` — distinct non-null districts of gardeners with growing plants, sorted.
  - `GET /admin/plants/overview?district=` → `{ districts: string[], most_grown: Row[], not_in_catalogue: Row & { draft_exists: boolean }[], care_not_reviewed: Row[] }`, `Row = { key, name, plants, gardeners }`, each list sorted by plants desc then name.
    - most_grown: CROP by `crop_id` (name from catalogue; unknown id → key `crop:<id>`, name the id); TREE/FLOWER by resolved family (name: fruit type plain entry `display_name` / perennial `name`), generics excluded.
    - not_in_catalogue: generic families, grouped by lower-cased trimmed `species || name`; `draft_exists` when a DRAFT fruit type `match_aliases`, DRAFT perennial `aliases`/`name`, or DRAFT crop `name`/`aliases` occurs as a whole word in that text (case-insensitive).
    - care_not_reviewed: TREE families (non-generic) with no APPROVED tree-care row.
  - `district` DTO: optional string, max 100.

- [ ] **Step 1: Write failing e2e tests** (seed users with districts and plants via fixtures `seedUser`/`seedPlant`; trees typed as "Mango"/"Aam", a crop with a real `crop_id`, a tree "Kathal" that no approved fruit type matches, an ended plant, a gardener with no district):
  - most_grown counts plants and distinct gardeners per entry; ended plant not counted; no-district gardener counted with no filter, not under `district=Patna` (Review Focus 4).
  - `district=patna` (lower case) equals `Patna`.
  - "Kathal" appears in not_in_catalogue with `draft_exists: false`; after inserting a DRAFT fruit type whose `match_aliases` include "kathal", `draft_exists: true` (cleanup in afterEach).
  - a tree of a family with no approved tree care appears in care_not_reviewed; mango does not (Review Focus 3).
  - `districts` lists Patna; response contains no `user_id`, email or name of a gardener (stringify check); app user token → 401.
- [ ] **Step 2: Run** `npx jest --config test/jest-e2e.json test/e2e/admin-plants` — Expected: FAIL.
- [ ] **Step 3: Implement** repository reads, service grouping, mapper, controller.
- [ ] **Step 4: Run** the e2e file plus `test/e2e/admin` (all admin specs), `npx tsc --noEmit`, `npm run lint` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): what gardeners grow`.

### Task 4: Admin site — catalogue lists

**Files:**
- Create: `admin/src/lib/catalogue-schemas.ts`, `admin/src/screens/plants/CatalogueScreen.tsx`, `admin/src/screens/plants/kinds.ts`, `admin/src/ui/StatusBadge.tsx`
- Modify: `admin/src/app/Layout.tsx` (nav item "Plants" → `/plants`, icon `potted_plant`), `admin/src/app/routes.tsx`, `admin/src/lib/queries.ts` (keys `catalogue`, `catalogueList(kind,q,status,page)`, `catalogueEntry(kind,key)`, `plantsOverview(district)`), `admin/src/ui/index.ts`
- Test: `admin/src/screens/plants/CatalogueScreen.test.tsx`, update `DashboardScreen.test.tsx` nav test

**Interfaces:**
- Consumes: Task 2 JSON.
- Produces: zod `catalogueSummarySchema`, `catalogueRowSchema`; `KINDS: Array<{ kind, label }>` = crops "Vegetables", flowers "Seasonal flowers", fruit-types "Fruit trees", perennial-flowers "Perennial flowers", season-guide "Season tips", advice "Advice"; `StatusBadge({ status })` shows "Draft"/"Approved"/"Retired"; route `/plants?kind=crops` (kind in the query string, default crops); top links "Catalogue" (`/plants`) and "What gardeners grow" (`/plants/growing`).

- [ ] **Step 1: Write failing tests:** header shows "Catalogue version 14" and "57 approved · 2 draft · 1 retired" (omit a zero part); six tabs as links; rows show name, Hindi name, family, journey ("Nursery"/"Direct"/"Plant"), status badge; an unreadable row shows "Can't be read"; typing in "Search" requests `q=` (debounced, page 1); status select requests `status=DRAFT&page=1`; switching tab requests that kind at page 1; empty → "Nothing here"; row name links to `/plants/crops/tomato`; nav has "Plants" → `/plants`.
- [ ] **Step 2: Run** `cd admin && npx vitest run` — Expected: FAIL.
- [ ] **Step 3: Implement** reusing `TextField`, `SelectField`, `Pager`, `useDebounced`, the users-list paging pattern.
- [ ] **Step 4: Run** `npx vitest run && npx tsc -b && npm run lint` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin-site): plant catalogue lists`.

### Task 5: Admin site — catalogue entry pages

**Files:**
- Create: `admin/src/screens/plants/EntryScreen.tsx` (route `/plants/:kind/:key`, picks a view by kind), `admin/src/screens/plants/entries/CropEntry.tsx`, `FruitTypeEntry.tsx`, `PerennialFlowerEntry.tsx`, `SeasonGuideEntry.tsx`, `AdviceEntry.tsx`, `admin/src/ui/MonthStrip.tsx`
- Modify: `admin/src/lib/catalogue-schemas.ts` (detail schemas, one per kind, discriminated on `readable`)
- Test: `admin/src/screens/plants/EntryScreen.test.tsx`, `admin/src/ui/MonthStrip.test.tsx`

**Interfaces:**
- Consumes: Task 2 detail JSON.
- Produces: `MonthStrip({ label, windows: Array<[number, number]> })` — 12 cells Jan–Dec, cells inside any window marked (`aria-label="Jan: sow"` / `"Jan: —"`); a window `[11, 2]` wraps the year.

- [ ] **Step 1: Write failing tests:** MonthStrip marks Nov, Dec, Jan, Feb for `[11,2]` and nothing else. Entry pages: a draft shows "Draft — not shown to gardeners yet"; crop shows a strip per climate group (Plains, Peninsular, Hills), "Sprouts in 5–10 days", first harvest days, method label, care steps "Day 30 after transplanting: <title>", Hindi name, notes; fruit type shows life ("First fruit in 36–60 months"), the year start month name, varieties table, a region calendar of care titles by month, or "Care not reviewed yet" when `care_reviewed` is false; perennial flower shows bloom strips and care by month; season tip shows 12 months with headline and points; advice shows English and Hindi; unreadable shows "Can't be read" and each problem; 404 shows "No such catalogue entry".
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.** Tree care month: the item's `when` anchor month when it has one; anchors without a month (relative to planting) are listed under "Timed from planting" with their offset in plain words.
- [ ] **Step 4: Run** vitest, tsc, lint — Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin-site): catalogue entry pages`.

### Task 6: Admin site — what gardeners grow

**Files:**
- Create: `admin/src/screens/plants/GrowingScreen.tsx` (route `/plants/growing`)
- Modify: `admin/src/lib/catalogue-schemas.ts` (`plantsOverviewSchema`), `routes.tsx`
- Test: `admin/src/screens/plants/GrowingScreen.test.tsx`

**Interfaces:**
- Consumes: Task 3 JSON.

- [ ] **Step 1: Write failing tests:** three tables "Most grown", "Not in the catalogue", "Care not reviewed yet" with name, plants, gardeners; a not-in-catalogue row with `draft_exists` shows "Draft exists"; District select lists "All districts" + `districts` and choosing Patna requests `district=Patna`; each empty table shows "None"; error shows retry.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** vitest, tsc, lint, `npm run build` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin-site): what gardeners grow`.

Deploy (backend on Render, then `cd admin && vercel deploy --prod --scope ray-play-labs`) only on the owner's say-so, after the final review. No migration, no catalogue push.
