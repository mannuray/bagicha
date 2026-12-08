# Budtale admin console: reference pages (regions, growing methods, care steps)

Status: approved by owner in conversation 2026-12-08 ("that right").
Builds on the Phase 2 plants design (`2026-12-08-admin-console-plants-design.md`);
everything there about read-only access, reading Neon and never the seed files,
English-only text and the coding standard still holds.

## Why

The owner wants to see the shared items that plants hang off ("master items like
region etc"): which regions exist and what's in them, the growing methods, and the
care-step wording. Today regions are only in code, and methods and care steps only
show up inside each crop's page.

## Goals

- A **Reference** tab under Plants with three lists: Regions, Growing methods, Care
  steps. Every row has a View button (owner: never a clickable row).
- **Regions:** the 7 regions. Each row shows its climate group (Plains, Peninsular,
  Hills, by the app's own rule `climateGroupFor`), how many states and districts it
  has, and gardeners in it (counted like the app: their chosen region, else the one
  their district resolves to, i.e. `regionFor`).
- **Region page:** its states, each with its districts (selectable ones; districts
  that are never offered are left out); fruit trees with a calendar for the region
  (own items or "same as" another region); its season tips entry. Each item links
  to its catalogue page.
- **Growing methods:** key, label, journey, short name, material and status, plus
  the vegetables and seasonal flowers using it. Each links to its catalogue page.
- **Care steps:** key, title, reminder title and status, plus the crops using it.
  Each links to its catalogue page.

## Non-goals

- Editing anything. No database change.
- District-level gardener counts (the overview already filters by district).

## Approaches

- **A. Backend admin routes build the views (chosen).** Regions come from the
  regions module's public `DISTRICTS`, the climate group from the existing rule,
  gardener counts from a repository query, methods and care steps from
  `CatalogueReader` (all statuses).
- **B. Copy the district list into the admin site.** That's about 1,100 lines
  duplicated, and they'd drift from what the app matches. Ruled out.
- **C. Leave methods and care steps inside crop pages only.** Not what was asked.

## Backend

Under `/api/v1/admin/reference`, admin-guarded, read-only:

| Route | Returns |
|---|---|
| `GET /regions` | one row per region: key, climate group, states, districts, gardeners |
| `GET /regions/:region` | that row plus states with district names, fruit types with care there, season-guide entry key and status |
| `GET /methods` | each method with its fields, status and the crops using it (key, name, kind, status) |
| `GET /care-steps` | each step with its fields, status and the crops using it |

An unknown region is a 404. Lists are short (7 regions, a handful of methods,
tens of care steps), so they aren't paged.

## Left to the builder

- Module placement, respecting module boundaries. The climate-group rule is reached
  through a public index, not copied.
- Layout of the pages, in the style of the redesigned entry pages.
- Linking region names on other pages is out of scope for now.
