# Budtale admin console

Status: approved by owner 2026-12-07 (Phase 1 to plan). Reviewed by a builder check; its
questions are settled in the text (marked as Claude's calls).

## Why

Budtale's app side is close to complete. Running it still goes through Claude
sessions, Terminal commands and direct database queries: turning plant chat on
for someone, looking an account up, seeing how many people use the app. The
owner wants an admin console so these jobs have a proper home, starting with
users and a dashboard, then the plant catalogue, then operations.

An admin API already exists (live since 2026-12-07): a separate `admins` table
with email and password, `POST /api/v1/admin/auth/login` (8-hour token, audience
`budtale-admin`, refused by the app API and the reverse), `GET
/api/v1/admin/users?email=`, and `PUT /api/v1/admin/users/:id/plant-chat`, each
change audited. See `docs/deploy.md` ("Admin accounts and plant chat access").

## Goals

- One place for the owner to see how Budtale is doing and to manage gardener
  accounts, without Terminal or SQL.
- Everything it changes is audited, like the plant chat switch.
- Meets `docs/coding-principles.md` like the rest of the code (owner's
  requirement): SOLID, repositories for persistence, one view mapper per
  response, paginated lists, validated DTOs, guarded routes, test-first.

## Non-goals

- Editing the plant catalogue or care advice. Care content goes through the
  source check and the owner's explicit approval (the add-plant flow); an edit
  box in the console would skip that. The console only shows the catalogue.
- Editing a gardener's profile, garden or plants for them.
- Signing in as a gardener ("impersonation").
- Erasing accounts from the console. Erasure stays an explicit, separate
  decision (for example the 8 bogus accounts wait for the owner's "erase them").
- Payments and subscriptions management (no payments yet).
- Community moderation (community isn't in the app yet; reports exist only in
  the backend).
- More than one kind of admin, password reset, two-factor sign-in.

## Anti-goals (would make it a failure even if it works)

- Showing a gardener's private content: photos, journal entries, chat text,
  diagnosis messages, exact location (latitude/longitude). The console shows
  account details and counts only. Showing private content would need the
  privacy policy changed first.
- Admin code or the admin login reaching gardeners' phones (it must not ship
  in the app or its live updates).

## Approaches considered

- **A. `/admin` pages inside the current app (`web/`).** Reuses the screens
  kit and API client, but the app is also the phone bundle: admin code would
  ship in every live update, and two kinds of login would share one session.
- **B. A separate admin website in the same repo (chosen by the owner).** New
  `admin/` folder, own Vercel project. Nothing reaches phones; logins stay apart.
  Cost: some small UI pieces are duplicated, and the backend's `WEB_ORIGINS`
  must allow the new address.
- **C. A generated admin (e.g. AdminJS) on the server.** Fastest, but shows
  every table by default (breaks the privacy anti-goal), doesn't meet the coding
  standard, and doesn't look like Budtale. Ruled out.

## The console (Approach B)

### Shape

- `admin/` at the repo root: React 19, Vite, TypeScript, Tailwind 4, TanStack
  Query, react-router, zod; tests with Vitest, Testing Library and MSW. Same
  stack and versions as `web/`, so the code reads the same.
- Looks like Budtale: the same colour tokens and fonts as `web/src/index.css`
  and the app icon from `docs/brand/`. Copying the tokens (rather than sharing a
  package) is accepted duplication. *(Claude's call.)*
- Laptop first (tables, search), still usable on a phone.
- English only: one user, no Hindi. *(Claude's call.)*
- Hosted as Vercel project `budtale-admin` on the ray-play-labs account
  (`budtale-admin.vercel.app`); not linked from the public site. Pages carry
  `noindex` and refuse to be framed.
- The admin token lives in `sessionStorage`: closing the tab signs out, and it
  expires after 8 hours anyway. Any 401 sends the admin back to sign-in.
  *(Claude's call.)*

### Phase 1: sign-in, dashboard, users, audit log

**Sign-in.** Email and password against the existing login endpoint. The
existing rate limit (10 tries per 15 minutes per address) and single error
message stay.

**Dashboard.** One screen of numbers, each from the database at request time:

- Gardeners: total, new in the last 7 days, waiting to be deleted.
- Active in the last 7 days (needs `last_seen_at`, below; an account waiting to
  be deleted still counts if it opened the app).
- Plants growing (not ended).
- Scans in the last 7 days (diagnosis sessions started).
- Plant chat: gardeners with it on, messages sent today (India day).

**Gardener emails.** The console shows and searches by email. The privacy
policy names "to help if you can't sign in" as a purpose of the email and only
promises it is never shown to other gardeners; account support is that purpose.
The `users.email` schema comment ("Shown only to the user themselves") is
updated to say the admin console shows it too. *(Claude's call.)*

**Users list.** Search by email or name (any letter case, part of the text),
newest first, 20 a page with page controls. Each row: name, email, district,
joined, last seen, plant chat on/off.

**One gardener's page.** Name, email, district, region, joined, last seen,
plants growing and ended (counts), paid status and expiry, deletion state and
date, plant chat switch, and "Sign out everywhere" (ends every sign-in of that
account, as the app's own sign-out does). Both actions ask for confirmation in
the page and are audited.

**Audit log.** Admin actions only (`ADMIN_SIGNED_IN`,
`PLANT_CHAT_ACCESS_CHANGED`, `ADMIN_SIGNED_OUT_USER`), newest first, 50 a page,
filter by action. Shows time, action, which admin, the target and the snapshot.
Read-only. The gardeners' own events stay out: some of their snapshots hold
private content (`COMMUNITY_REPORT_FILED` keeps an excerpt of a post and the
reporter's words; `SUBSCRIPTION_CHANGED` keeps payment ids). *(Claude's call,
from the privacy anti-goal.)*

**Backend for Phase 1** (all under `/api/v1/admin`, admin-guarded, in the
existing `admin` module):

| Route | Purpose |
|---|---|
| `GET /dashboard` | the dashboard numbers |
| `GET /users?q=&page=` | paginated search; replaces the current `?email=` form |
| `GET /users/:id` | one gardener's page |
| `PUT /users/:id/plant-chat` | exists |
| `POST /users/:id/sign-out` | bumps the user's token version; audited `ADMIN_SIGNED_OUT_USER` |
| `GET /audit?action=&page=` | paginated admin audit events |

- `users.last_seen_at` (new column, nullable): set by `GET /user/me`, which the
  app already calls on open and on return to the front, at most once an hour
  per user (a conditional update, no extra read). Null = not seen since this
  shipped. Index it for the 7-day count.
- Audit events by admins record `actor_user_id = null` and `admin_id` in the
  snapshot, as the plant chat switch does today.
- The dashboard and list queries read through repositories; no raw Prisma in
  services.

### Phase 2: the catalogue and plants overview (outline)

- Read-only catalogue browser: crops, seasonal and perennial flowers, fruit
  trees, with their care calendars and the catalogue version.
- Plants overview as numbers only: most-grown crops and trees, by district.

### Phase 3: operations (outline)

- AI use per day (scans and chat messages), as a stand-in for the Gemini bill.
- Reminders sent per day.
- Account-erasure queue (who is due, when), read-only.
- Which app update phones run: phones don't report this today, so it needs a
  small report from the app first.

Phases 2 and 3 each get their own short design pass before planning.

## Constraints

- `docs/coding-principles.md` and its §8 checklist, test-first.
- Deploy order for Phase 1: Neon migration (`last_seen_at`) → backend (Render)
  → admin site (Vercel) → owner adds the admin origin to `WEB_ORIGINS` on
  Render (a setting change: the owner's explicit yes).
- The app and backend keep working if the admin site is down.

## Left to the builder

- Component structure, file layout inside `admin/`, table and form widgets.
- Exact dashboard query shapes and indexes beyond `last_seen_at`.
- Copy and empty/error states, following the app's tone.
