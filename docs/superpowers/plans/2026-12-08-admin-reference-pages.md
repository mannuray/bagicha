# Admin reference pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Reference tab under Plants listing regions, growing methods and care steps, plus a page per region.

**Architecture:** A new `AdminReferenceController` (`admin/reference`) and `AdminReferenceService` in the admin module. Regions are built from the regions module's public `DISTRICTS` and `regionFor`, and from plant-ledger's public `climateGroupFor`; gardener counts come from one new `AdminInsightsRepository` read. Methods, care steps, tree care and season guide come from `CatalogueReader.inventory()` (all statuses). The admin site adds schemas, a Reference screen with three lists, and a Region screen.

**Tech Stack:** NestJS + Prisma (Jest e2e), React 19 + TanStack Query + react-router + zod 4 (Vitest + MSW).

**Spec:** `docs/superpowers/specs/2026-12-08-admin-reference-pages-design.md`

## Global Constraints

- Read-only, admin-guarded (`AdminJwtGuard` as on the other admin controllers); no database change, no audit entries.
- Reads Neon (via `CatalogueReader`) and the backend's own district list; never the seed files.
- English-only new strings. Every list row has a View button (`ViewLink`); rows themselves are not clickable.
- `docs/coding-principles.md` §8 checklist; test-first; reach other modules only through their `index.ts`.

## Review Focus

- A region with no gardeners and no tree care (e.g. HILLS_COOL in a fresh DB) must show 0 and empty sections, not fail. Covered by the Task 1 test "an empty region shows zeros".
- A district whose `selectable` is false must not be listed; a gardener whose profile has no region but a district (older profiles) still counts in that district's region. Covered by Task 1 tests.
- An unreadable method or care-step row must be listed as "Can't be read", not drop the list. Covered by the Task 2 test.
- A region key in another case or unknown (`north_india`, `MARS`) gives 404 `REGION_NOT_FOUND`. Covered by Task 1.
- A crop counted under a method or care step only if its own row is readable; drafts are listed and marked. Covered by Task 2.

---

### Task 1: Backend regions

**Files:**
- Create: `backend/src/modules/admin/admin-reference.service.ts`, `backend/src/modules/admin/views/admin-reference.view.ts`
- Modify: `backend/src/modules/admin/admin-insights.repository.ts` (add `gardenerPlaces`), `admin.controller.ts` (add `AdminReferenceController`), `admin.module.ts` (register both)
- Test: `backend/test/e2e/admin-reference.e2e-spec.ts`

**Interfaces:**
- Produces:
  - `AdminInsightsRepository.gardenerPlaces(): Promise<Array<{ region_cluster: RegionCluster | null; district: string | null }>>` (every user).
  - `AdminRegionRow { key: RegionCluster; climate_group: ClimateGroup; states: number; districts: number; gardeners: number }`
  - `AdminRegion extends AdminRegionRow { state_list: Array<{ name: string; districts: string[] }>; fruit_types: Array<{ key: string; name: string; status: CatalogueStatus; same_as: RegionCluster | null }>; season_guide: { key: string; status: CatalogueStatus } | null }`
  - `GET /api/v1/admin/reference/regions` → `AdminRegionRow[]` in `RegionCluster` enum order.
  - `GET /api/v1/admin/reference/regions/:region` → `AdminRegion`; unknown → 404 `REGION_NOT_FOUND` (a `NotFoundError` like `CatalogueEntryNotFoundError`).
- Rules: count gardeners with `regionFor(user)`. Districts: only `selectable !== false`, names sorted; states sorted by name. Fruit types: a tree-care row with a readable value counts when `regions[region]` exists or any `kinds[].regions[region]` exists; `same_as` is the family-level `sameAs` or null; `name` is the fruit-plant `display_name` whose key equals the family, else the key. Season guide: the season-guide row whose key is the region.

- [ ] **Step 1: Write the failing e2e tests** in `admin-reference.e2e-spec.ts`, set up like `admin-dashboard.e2e-spec.ts` (resetDb, owner admin, `get()` helper; seed the catalogue as `admin-catalogue.e2e-spec.ts` does):
  - `lists the seven regions with climate group, counts and gardeners`: seed a user `{ region_cluster: 'SOUTH_DECCAN' }` and one `{ region_cluster: null, district: 'Patna' }`; expect 7 rows, keys in enum order, `NORTH_INDIA.climate_group === 'PLAINS'`, `SOUTH_DECCAN.climate_group === 'PENINSULAR'`, `HILLS_COOL.climate_group === 'HILLS'`, `EAST_INDIA.gardeners === 1` (Patna), `SOUTH_DECCAN.gardeners === 1`, and `NORTH_INDIA.districts` equal to the count of selectable `DISTRICTS` in that region (import `DISTRICTS` from the regions index).
  - `shows a region's states, districts, fruit trees and season tips`: `GET /regions/NORTH_INDIA` has a state `Punjab` whose districts include `Ludhiana` sorted; `fruit_types` contains `{ key: 'mango', status: 'APPROVED' }` (seeded tree care); `season_guide` is `{ key: 'NORTH_INDIA', status: 'APPROVED' }`; no listed district has `selectable: false` in `DISTRICTS`.
  - `an empty region shows zeros`: `GET /regions/HILLS_COOL` has `gardeners: 0` and returns 200.
  - `says when there is no such region`: `MARS` and `north_india` both → 404 with code `REGION_NOT_FOUND`.
  - `is closed to app user tokens`: 401 with a gardener token.

- [ ] **Step 2: Run** `cd backend && npx jest --config test/jest-e2e.json admin-reference` → FAIL (404 on the routes).

- [ ] **Step 3: Implement** the repository method, the view builders in `admin-reference.view.ts` (`toRegionRows(places, inv?)`, `toRegion(key, places, inv)`: pure functions taking the loaded data), the service (`regions()`, `region(key: string)`, validates `key` against `Object.values(RegionCluster)`), and the controller.

- [ ] **Step 4: Run** the same command → PASS; then `npx tsc --noEmit -p tsconfig.json` and `npm run lint` clean.

- [ ] **Step 5: Commit** `feat(admin): reference regions`.

### Task 2: Backend growing methods and care steps

**Files:**
- Modify: `admin-reference.service.ts`, `views/admin-reference.view.ts`, `admin.controller.ts`
- Test: `backend/test/e2e/admin-reference.e2e-spec.ts`

**Interfaces:**
- Produces:
  - `AdminUsedBy { key: string; name: string; kind: 'crops' | 'flowers'; status: CatalogueStatus }`
  - `AdminMethodRow { key; status; readable: boolean; label: string | null; journey: Journey | null; short: string | null; material: string | null; used_by: AdminUsedBy[] }`
  - `AdminCareStepRow { key; status; readable: boolean; title: string | null; label_title: string | null; used_by: AdminUsedBy[] }`
  - `GET /api/v1/admin/reference/methods` → `AdminMethodRow[]`; `GET /api/v1/admin/reference/care-steps` → `AdminCareStepRow[]`, both in catalogue order.
- Rules: `used_by` lists readable crop rows only (`value.method === key`, or `value.care.some(s => s.key === key)`), with `kind` from `value.kind` (`CROP` → `crops`, `FLOWER` → `flowers`); unreadable method/care-step rows are listed with `readable: false` and null fields.

- [ ] **Step 1: Write failing tests**:
  - `lists growing methods with the crops that use them`: the row for `NURSERY_TRANSPLANT` has `journey: 'NURSERY'` and `used_by` containing `{ key: 'tomato', kind: 'crops', status: 'APPROVED' }`.
  - `lists care steps with the crops that use them`: a seeded step used by tomato lists tomato; its `title` contains `{name}`.
  - `lists a method row it cannot read`: insert a `catalogueMethod` row with bad JSON values (as the catalogue e2e does for crops) → listed with `readable: false`, `label: null`, and the list is 200.
- [ ] **Step 2: Run** → FAIL (404).
- [ ] **Step 3: Implement** `toMethodRows(inv)`, `toCareStepRows(inv)` and the two routes.
- [ ] **Step 4: Run** → PASS; tsc and lint clean; whole e2e suite `npm run test:e2e` green.
- [ ] **Step 5: Commit** `feat(admin): reference methods and care steps`.

### Task 3: Admin site Reference tab and pages

**Files:**
- Create: `admin/src/lib/reference-schemas.ts`, `admin/src/screens/plants/ReferenceScreen.tsx`, `admin/src/screens/plants/RegionScreen.tsx`, tests beside each
- Modify: `admin/src/screens/plants/PlantsTabs.tsx` (add "Reference"), `admin/src/app/routes.tsx` (`/plants/reference`, `?list=regions|methods|care-steps`, default regions; `/plants/reference/regions/:region`), `admin/src/lib/queries.ts`

**Interfaces:**
- Consumes: Task 1–2 routes and shapes (zod `looseObject` schemas mirroring them).
- Produces: `ReferenceScreen`, `RegionScreen`; `queryKeys.referenceRegions`, `referenceRegion(key)`, `referenceMethods`, `referenceCareSteps`.

- [ ] **Step 1: Write failing tests** (MSW):
  - `ReferenceScreen`: `lists regions with their climate group and gardeners` (row "North India" shows "Plains", gardeners count, and a link named `View North India` to `/plants/reference/regions/NORTH_INDIA`); `switches to growing methods` (sub-tab "Growing methods" shows "Nursery, then transplant" and a used-by link "Tomato" to `/plants/crops/tomato`); `shows care steps with the crops using them`; `marks a row it cannot read` ("Can't be read").
  - `RegionScreen`: `lays out a region` (heading "North India", "Plains", a region section per state listing districts, fruit tree link `View Mango` → `/plants/fruit-types/mango`, "Same as North India" where `same_as` is set, season tips link → `/plants/season-guide/NORTH_INDIA`); `says when there is no such region` (404 → "No such region").
  - `PlantsTabs` test (existing tab test in `CatalogueScreen.test.tsx`/`GrowingScreen.test.tsx`): tabs now include "Reference".
- [ ] **Step 2: Run** `cd admin && npx vitest run` → the new tests FAIL.
- [ ] **Step 3: Implement** the screens in the redesigned style (`Block`, `Stats`/`Stat`, `Facts`, `Chips`, `ViewLink`, `StatusBadge` from `entries/parts` and `ui`); region names through `humanize`.
- [ ] **Step 4: Run** `npx vitest run`, `npx tsc -b`, `npm run lint`, `npm run build` → all clean.
- [ ] **Step 5: Commit** `feat(admin-site): reference pages`.

### Finish

Whole-branch review (fresh reviewer), fix Critical/Important, then deploy on the owner's say-so: backend first (Render), then the admin site (Vercel). No migration, no catalogue push.
