# Budtale admin console, Phase 2: plant data

Status: agreed with owner 2026-12-08 in conversation; awaiting approval of this document.
Builds on `docs/superpowers/specs/2026-12-07-admin-console-design.md` (Phase 1, live
at https://budtale-admin.vercel.app). Everything there about the console's shape,
sign-in, hosting, look, English-only text and the coding standard still holds.

## Why

The plant catalogue (what Budtale knows about each vegetable, flower and fruit tree)
lives in Neon and is only visible through Claude sessions, the seed files in the repo,
or SQL. The owner wants to see it in the console, and to see what gardeners actually
grow, so that choosing and checking plants has a proper home. Later the console may
also become where new plants are approved (see "Later"), so the browser should show
drafts from the start.

## Goals

- Browse the live catalogue, every kind, including drafts and retired entries, laid
  out to read (not raw JSON).
- See what gardeners grow, as numbers only, by district.
- See what gardeners grow that the catalogue doesn't cover, to pick the next plant.
- Meet `docs/coding-principles.md` and its §8 checklist, test-first (owner: no SOLID
  violations).

## Non-goals

- Editing, adding, approving or retiring catalogue entries (owner: read-only for
  now). Care content still goes through the add-plant flow: draft, source check,
  owner's yes, seed files, push.
- Crop photos in the console. Today they ship inside the gardener app; the admin site
  takes no files from `web/`. Moving them to S3 is part of "Later".
- Methods and care-step wording as their own screens: they appear inside the crops
  that use them.

## Anti-goals

- Showing any gardener by name, email or plant in the overview: it is counts only.
  (The free text gardeners typed for an unmatched plant name is shown only as a
  grouped, lower-cased name with a count, never with who typed it.)
- The console's view drifting from what the app serves: it reads Neon, never the
  repo's seed files.

## Approaches considered

- **A. Admin routes read the catalogue tables directly, all statuses (chosen).** Load
  every row, check it with the same schemas the push and the app use, map to admin
  views. The catalogue is a few hundred rows, so load whole and filter in memory.
- **B. Reuse the app's in-memory catalogue (`CatalogueStore`).** It holds only
  approved and retired entries: drafts would never show. Ruled out.
- **C. Read the repo's seed files.** Shows what is about to be pushed, not what is
  live. Ruled out.

## What it shows

A new side-menu item **Plants** with two screens.

### Catalogue

- Header: the catalogue version (`catalogue_meta.version`) and counts by status
  across all kinds ("57 approved · 2 draft · 1 retired").
- Tabs: Vegetables, Seasonal flowers, Fruit trees, Perennial flowers, Season tips,
  Advice. Each a list with search (name, alias or Hindi name, any letter case, part of
  the text) and a status filter (all, draft, approved, retired), in catalogue order
  (`sort_order` where the table has one, else key).
- List columns: name, Hindi name, family, journey (vegetables and seasonal flowers),
  status.
- One entry's page, by kind:
  - **Vegetable / seasonal flower:** sowing months as a 12-month strip per climate
    group (Plains, Peninsular, Hills); days to sprout, to transplant, to first
    harvest (and per-group harvest where set), harvest span, thinning and succession;
    the planting method's wording; care steps in order with their reminder titles
    ("Day 30 after transplanting: …"); sun, tags, guide text, description,
    scientific name; Hindi wording beside the English; source notes.
  - **Fruit tree** (a fruit type): match words, life profile (first fruit,
    productive until, lifespan), the month its fruiting year starts; its named
    varieties (add-tree entries) with Hindi names and regions; its tree care per
    region as a month-by-month calendar, sources, regions still pending; or "Care
    not reviewed yet" when the family has no tree care.
  - **Perennial flower:** bloom months and care per climate group, first bloom and
    lifespan, Hindi wording, notes.
  - **Season tips:** a region's twelve months of season, headline and points.
  - **Advice:** the key, English and Hindi text, notes.
- Every page shows its status; a draft is marked clearly as not yet shown to
  gardeners.

### What gardeners grow

- Counts of plants growing now (not ended), grouped by catalogue entry: name, plants,
  gardeners. Most grown first. Filter by district (the gardener's district; "All" by
  default).
- **Matching a plant to the catalogue works the way the app does.** Vegetables and
  seasonal flowers carry their `crop_id`. Trees and perennial flowers don't store a
  family (new plants never get `species_family`); the app works it out each time from
  name, species and variety (`SpeciesResolver` in plant-ledger, which falls back to
  `generic_perennial` / `generic_flower`). The overview uses that same resolver, so it
  agrees with what gardeners see. It is reached through plant-ledger's public index,
  not copied. *(Claude's call: counting only stored columns would put almost every
  tree in "Not in the catalogue" and mislead the owner.)* Growing plants are loaded
  and resolved in memory; at today's size that is cheap.
- Matching uses the approved and retired catalogue, like the app: a plant matched
  only by a draft is still "not in the catalogue" for gardeners. Such a row is marked
  "draft exists" so the owner sees it is already in progress. *(Claude's call.)*
- **Not in the catalogue:** plants the resolver put in a generic family, grouped by
  their lower-cased, trimmed name, with plants and gardeners counts. Follows the
  district filter. *(Claude's addition, agreed by the owner.)*
- **Care not reviewed yet:** fruit families gardeners grow that have no approved
  tree-care row in Neon, per family, with plants and gardeners counts; follows the
  district filter. The fruit-tree page uses the same meaning, and lists the family's
  pending regions separately. The `CARE_PENDING` list in the seed files is not read.
  *(Claude's call: the console reads Neon only.)*
- Numbers come from the database at request time, through a repository.

## Backend

All under `/api/v1/admin`, admin-guarded, read-only, in the existing `admin` module
(or a small `admin` sub-area that depends on the `catalogue` module's public index;
builder's call, respecting module boundaries).

| Route | Purpose |
|---|---|
| `GET /catalogue` | version and counts by status |
| `GET /catalogue/:kind?q=&status=&page=` | one kind's list, paginated (`kind` = crops, flowers, fruit-types, perennial-flowers, season-guide, advice) |
| `GET /catalogue/:kind/:key` | one entry, mapped for reading |
| `GET /plants/overview?district=` | most grown, not in catalogue, pending care |

- Catalogue reads go through `CatalogueRepository` (all statuses). Each row is checked
  on its own with that kind's existing schema (from `catalogue/domain/schemas.ts`,
  exported through the catalogue module's index); a row that fails is listed with
  "Can't be read" and its page shows the problem, instead of the list failing.
  Cross-record checks (a crop's method exists, approved entries don't point at
  drafts, no shared aliases) stay where they are, in `validateSeed`, which already
  stops a bad push. *(Claude's call: a bad draft must not hide the rest; splitting
  `validateSeed` would touch the push and the app's loader for little gain.)*
- No database change. No writes, so no audit entries.

## Later (not this phase)

- **Approve in the console (owner's likely direction, "option B"):** Claude drafts,
  source-checks and pushes as DRAFT; the owner approves or sends back in the console,
  audited. Needs the push to stop overwriting a console approval.
- **Crop photos in S3:** same bucket as gardener photos, a `catalogue/` folder, the
  photo's name stored on the entry; the app caches them and falls back to the family
  icon.
- Phase 3 (operations) keeps its own design pass.

## Constraints

- Deploy: backend (Render) then admin site (Vercel). No migration, no catalogue push.
- The app and backend keep working if the admin site is down.

## Left to the builder

- Component structure, tab and table widgets, the month-strip and calendar layout.
- Exact query shapes for the overview and how unmatched names are grouped.
- Copy and empty/error states, in the app's tone.
