# Admin console, Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A separate admin website (`admin/`) where the owner signs in and sees a dashboard, searches gardeners, opens one gardener's page (plant chat switch, sign out everywhere) and reads the admin audit log, backed by new admin-guarded routes.

**Architecture:** Backend: the existing `backend/src/modules/admin` module grows read routes (dashboard, users, audit) and one action (sign-out), reading through repositories and answering through view mappers; `users.last_seen_at` is set by `GET /user/me`. Frontend: a new Vite + React app in `admin/`, its own small API client, session (token in `sessionStorage`) and screens; it never imports from `web/`.

**Tech Stack:** NestJS 11, Prisma, Jest + supertest e2e; React 19, Vite 8, TypeScript, Tailwind 4, TanStack Query 5, react-router 8, zod 4, Vitest 5, Testing Library, MSW 2. Same versions as `web/package.json`.

**Spec:** `docs/superpowers/specs/2026-12-07-admin-console-design.md` (approved 2026-12-07).

## Global Constraints

- Meets `docs/coding-principles.md` and its §8 checklist (owner: "no SOLID violations"): persistence only in repositories, one view mapper per response, DTOs validated, every admin route guarded by `AuthGuard(ADMIN_JWT)`, lists paginated, errors from `common/errors` with a reason code, test-first.
- Privacy anti-goal: no admin response or screen carries photos, journal text, chat text, diagnosis messages, latitude or longitude. Views are built field by field.
- Admin code never ships in `web/` or the phone app; `admin/` imports nothing from `web/`.
- Every admin change is audited with `actorUserId: null` and `admin_id` in the snapshot.
- Audit page lists only `ADMIN_SIGNED_IN`, `PLANT_CHAT_ACCESS_CHANGED`, `ADMIN_SIGNED_OUT_USER`.
- Users list: 20 a page, newest first; audit: 50 a page, newest first.
- Admin token in `sessionStorage`, key `budtale.admin.token`; any 401 returns to sign-in.
- English only in `admin/` (no i18n library).
- Commands: backend `cd backend && npx jest` / `npx jest --config ./test/jest-e2e.json <file>` (needs Docker: `bagicha_postgres`, `bagicha_redis`); admin `cd admin && npx vitest run`, `npx tsc -b`, `npm run lint`.

## Review Focus

1. Search text with `%`, `_` or a quote must match literally (Prisma `contains` escapes; test `q='50%'` finds only a name containing "50%"). → Task 2.
2. Page past the end (`page=99`) returns an empty page with correct totals, not an error. → Task 2.
3. A gardener id that isn't a UUID answers 422, an unknown UUID 404, for detail and sign-out. → Task 2.
4. The admin token expiring mid-session: the next request 401s and the console lands on sign-in with a "signed out, sign in again" note, not a blank page. → Task 4.
5. A gardener with no email and no name (old accounts) still lists and opens, shown as "No email" / "No name". → Tasks 2 and 6.

---

## File structure

Backend (`backend/`):
- `prisma/schema.prisma`, new migration `prisma/migrations/20261208100000_user_last_seen/` — `users.last_seen_at` + index.
- `src/modules/user/user.repository.ts` — `touchLastSeen`, `searchPage`.
- `src/modules/user/user.service.ts`, `user.controller.ts` — `GET /user/me` records last seen.
- `src/modules/admin/admin-insights.repository.ts` — read-only counts for the dashboard and a gardener's plant counts (a read model over users, plants, diagnosis sessions, plant chat turns; *ruling: one reporting repository in the admin module rather than reaching into four modules' services, which have no count APIs*).
- `src/modules/admin/admin-audit.repository.ts` — admin audit events page.
- `src/modules/admin/admin-users.service.ts` — search, detail, plant chat (exists), sign-out.
- `src/modules/admin/admin-dashboard.service.ts`, `admin-audit.service.ts`.
- `src/modules/admin/views/*.ts` — one mapper per response.
- `src/modules/admin/dto/*.ts` — query DTOs.
- `src/modules/admin/admin.controller.ts` — new routes.
- `test/e2e/admin.e2e-spec.ts` (extend), `test/e2e/admin-dashboard.e2e-spec.ts`, `test/e2e/user-me.e2e-spec.ts` (extend).

Admin site (`admin/`): `package.json`, `vite.config.ts`, `tsconfig*.json`, `index.html`, `vercel.json`, `public/` (icons), `src/main.tsx`, `src/app/` (App, routes, providers, Layout), `src/lib/` (api-client, errors, session, format), `src/screens/` (Login, Dashboard, Users, UserDetail, Audit), `src/styles/theme.css`, `src/test/` (setup, msw server, render helper).

---

### Task 1: Last seen

**Files:**
- Modify: `backend/prisma/schema.prisma` (User: `last_seen_at DateTime?`, `@@index([last_seen_at])`; update the `email` doc comment to "Shown to the user themselves and in the admin console; never logged.")
- Create: `backend/prisma/migrations/20261208100000_user_last_seen/migration.sql` — generate with `npx prisma migrate diff --from-schema-datamodel <copy of old schema> --to-schema-datamodel prisma/schema.prisma --script` (never a shadow DB URL derived with sed).
- Modify: `backend/src/modules/user/user.repository.ts`, `user.service.ts`, `user.controller.ts`
- Test: `backend/test/e2e/user-me.e2e-spec.ts`

**Interfaces:**
- Produces: `UserRepository.touchLastSeen(userId: string, now: Date): Promise<void>` — sets `last_seen_at = now` only when it is null or older than `now - 1 hour` (one conditional `updateMany`). `User.last_seen_at: Date | null`.

- [ ] **Step 1: Write the failing tests** in `user-me.e2e-spec.ts`:

```ts
it('records when the gardener was last seen', async () => {
  await me();
  const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  expect(row.last_seen_at).not.toBeNull();
});

it('updates last seen at most once an hour', async () => {
  const recent = new Date(Date.now() - 30 * 60_000);
  await prisma.user.update({ where: { id: user.id }, data: { last_seen_at: recent } });
  await me();
  expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).last_seen_at).toEqual(recent);
  const old = new Date(Date.now() - 2 * 3_600_000);
  await prisma.user.update({ where: { id: user.id }, data: { last_seen_at: old } });
  await me();
  expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).last_seen_at!.getTime()).toBeGreaterThan(old.getTime());
});

it('does not show last seen to the gardener', async () => {
  expect((await me()).body.data).not.toHaveProperty('last_seen_at');
});
```

- [ ] **Step 2: Run** `cd backend && npx jest --config ./test/jest-e2e.json test/e2e/user-me` — Expected: the two last-seen tests FAIL (column missing / null).
- [ ] **Step 3: Implement** the schema change, the migration, `touchLastSeen`, and `UserService.me(user)` becoming `async me(user: User): Promise<UserView>` that calls `touchLastSeen(user.id, this.clock.now())` (inject `Clock` from `common/time`) before returning the view. `UserView` stays unchanged.
- [ ] **Step 4: Run** the same command — Expected: PASS (7 tests). Then `npx jest` — Expected: all unit tests pass.
- [ ] **Step 5: Commit** `feat(user): record when a gardener was last seen`.

---

### Task 2: Admin users: search, detail, sign out

**Files:**
- Modify: `backend/src/modules/user/user.repository.ts` (`searchPage`; remove `findByEmail` once unused)
- Create: `backend/src/modules/admin/admin-insights.repository.ts`, `views/admin-user.view.ts`, `dto/search-users.dto.ts`
- Modify: `admin-users.service.ts`, `admin.controller.ts`, `admin.module.ts`, `audit/audit-action.ts` (add `ADMIN_SIGNED_OUT_USER`)
- Delete: `dto/find-users.dto.ts`
- Test: `backend/test/e2e/admin.e2e-spec.ts` (replace the "finding a gardener" block)

**Interfaces:**
- Produces (HTTP, all `AuthGuard(ADMIN_JWT)`):
  - `GET /api/v1/admin/users?q=&page=&page_size=` → page of `AdminUserRow` = `{ id, email: string|null, name: string|null, district: string|null, created_at: string, last_seen_at: string|null, plant_chat: boolean }`. `q` optional (empty = everyone), max 100 chars, matches email or name, case-insensitive, contains. Newest first. Default page_size 20 (`PaginationQueryDto`).
  - `GET /api/v1/admin/users/:userId` → `AdminUserDetail` = row fields + `{ region_cluster, plants_growing: number, plants_ended: number, subscription_tier, premium_expires_at: string|null, deletion_due_at: string|null }`. 404 `USER_NOT_FOUND`.
  - `POST /api/v1/admin/users/:userId/sign-out` → 204; bumps token version (existing `UserRepository.bumpTokenVersion`), audits `ADMIN_SIGNED_OUT_USER` `{ admin_id }`, target `user`. 404 `USER_NOT_FOUND`.
  - `PUT .../plant-chat` keeps answering `AdminUserDetail`.
- Produces (code): `UserRepository.searchPage(q: string | undefined, page: PageQuery): Promise<Page<User>>`; `AdminInsightsRepository.plantCounts(userId: string): Promise<{ growing: number; ended: number }>`.

- [ ] **Step 1: Write the failing e2e tests:**
  - lists everyone newest first with `pagination.total_items`; row has exactly the `AdminUserRow` keys (`Object.keys(row).sort()` equals the list).
  - `q=mali` matches `Mali@Example.test` by email and a user named "Mali Ram" by name; `q='50%'` finds only the user named "50% Shade" (Review Focus 1).
  - `page=99` → `items: []`, `has_next: false`, totals correct (Review Focus 2).
  - user with `email: null, name: null` lists with nulls (Review Focus 5).
  - detail shows `plants_growing: 2, plants_ended: 1` after seeding three plants (one with `ended_at`, `end_reason: 'WEATHER'`), and has exactly the `AdminUserDetail` keys (so no `latitude`/`longitude`).
  - detail `not-a-uuid` → 422; unknown UUID → 404 `USER_NOT_FOUND` (Review Focus 3); same for sign-out.
  - sign-out: the gardener's old token then gets 401 on `PATCH /user/profile`; one `ADMIN_SIGNED_OUT_USER` audit row with `snapshot: { admin_id }`.
  - all three new routes refuse a gardener token (401).
- [ ] **Step 2: Run** `npx jest --config ./test/jest-e2e.json test/e2e/admin` — Expected: new tests FAIL.
- [ ] **Step 3: Implement.** `searchPage` uses `where: q ? { OR: [{ email: { contains: q, mode: 'insensitive' } }, { name: { contains: q, mode: 'insensitive' } }] } : {}`, `orderBy: { created_at: 'desc' }`, `toSkipTake`, a `count` with the same where, `toPage`. Mappers `toAdminUserRow(user)` and `toAdminUserDetail(user, counts)` in `views/admin-user.view.ts`. `AdminUsersService.setPlantChat` returns the detail.
- [ ] **Step 4: Run** the admin e2e — Expected: PASS. Then `npx jest`, `npm run lint`, `npx tsc --noEmit -p tsconfig.json` — clean.
- [ ] **Step 5: Commit** `feat(admin): search gardeners, open one, sign them out`.

---

### Task 3: Dashboard and audit log

**Files:**
- Modify: `backend/src/modules/admin/admin-insights.repository.ts` (dashboard counts)
- Create: `admin-dashboard.service.ts`, `admin-audit.repository.ts`, `admin-audit.service.ts`, `views/admin-dashboard.view.ts`, `views/admin-audit.view.ts`, `dto/audit-query.dto.ts`, `admin-actions.ts`
- Modify: `admin.controller.ts`, `admin.module.ts`
- Test: `backend/test/e2e/admin-dashboard.e2e-spec.ts`

**Interfaces:**
- Produces (HTTP, admin-guarded):
  - `GET /api/v1/admin/dashboard` → `{ gardeners: { total, new_7d, pending_deletion, active_7d }, plants_growing, scans_7d, plant_chat: { users_on, messages_today } }` (all numbers). Windows: the last 7×24 h from `Clock.now()`; "today" = since `istDayStart(now)` from `common/time/ist`. `messages_today` counts `PlantChatTurn` with role `USER`. `scans_7d` counts `DiagnosisSession` by `created_at`.
  - `GET /api/v1/admin/audit?action=&page=&page_size=` → page of `AdminAuditItem` = `{ id, at: string, action, admin_email: string|null, target_type, target_id, snapshot }`, newest first, default page_size 50. `action` optional, must be one of `ADMIN_AUDIT_ACTIONS` (else 422). Never returns other actions.
- Produces (code): `ADMIN_AUDIT_ACTIONS = [ADMIN_SIGNED_IN, PLANT_CHAT_ACCESS_CHANGED, ADMIN_SIGNED_OUT_USER] as const` in `admin-actions.ts`. `admin_email` comes from the admin row named by `snapshot.admin_id` (or `target_id` for `ADMIN_SIGNED_IN`); null when that admin is gone.

- [ ] **Step 1: Write the failing e2e tests** (fixed clock via the test app's `Clock` override if `createTestApp` supports it, otherwise seed dates relative to `Date.now()`):
  - dashboard numbers match a seeded world: 3 gardeners (one created 10 days ago, one with `deletion_due_at`, one `last_seen_at` 2 days ago), 2 growing plants + 1 ended, 1 scan 3 days ago + 1 scan 9 days ago, plant chat on for 1, 2 user turns today + 1 assistant turn → `{ gardeners: { total: 3, new_7d: 2, pending_deletion: 1, active_7d: 1 }, plants_growing: 2, scans_7d: 1, plant_chat: { users_on: 1, messages_today: 2 } }`.
  - audit lists an admin sign-in and a plant chat change with `admin_email: 'owner@budtale.test'`, newest first; a seeded `COMMUNITY_REPORT_FILED` and `AUTH_SIGNED_IN` never appear, even with `action=COMMUNITY_REPORT_FILED` (422).
  - `action=PLANT_CHAT_ACCESS_CHANGED` returns only those.
  - both routes refuse a gardener token (401).
- [ ] **Step 2: Run** `npx jest --config ./test/jest-e2e.json test/e2e/admin-dashboard` — Expected: FAIL (404 routes).
- [ ] **Step 3: Implement.** Counts run in one `Promise.all`. The audit repository filters `action: { in: [...ADMIN_AUDIT_ACTIONS] }` (or the one asked), pages with `toSkipTake`/`toPage`; the service loads the named admins in one `findMany({ where: { id: { in } } })` through `AdminRepository` (add `findManyByIds(ids: string[])`) and maps with `toAdminAuditItem`.
- [ ] **Step 4: Run** the new e2e, the admin e2e, `npx jest`, lint, tsc — Expected: all pass.
- [ ] **Step 5: Commit** `feat(admin): dashboard numbers and admin audit log`.

---

### Task 4: Admin site skeleton and sign-in

**Files:**
- Create: `admin/package.json` (name `budtale-admin`, private; scripts `dev`, `build: "tsc -b && vite build"`, `lint: "oxlint"`, `test: "vitest run"`; deps and versions copied from `web/package.json` for react, react-dom, react-router, @tanstack/react-query, zod, @fontsource/noto-serif, @fontsource/manrope, material-symbols, tailwindcss, @tailwindcss/vite, vite, @vitejs/plugin-react, typescript, vitest, jsdom, msw, @testing-library/react, @testing-library/jest-dom, @testing-library/user-event, oxlint, @types/react, @types/react-dom), `vite.config.ts` (react + tailwind, port 5174), `vitest.config.ts` (like `web/vitest.config.ts`: `environment: 'jsdom'`, `setupFiles: ['src/test/setup.ts']`), `tsconfig.json`/`tsconfig.app.json`/`tsconfig.node.json`/`tsconfig.test.json` (mirroring `web/`), `index.html` (title "Budtale admin", `<meta name="robots" content="noindex, nofollow">`, favicons), `public/favicon-32.png`, `public/favicon-192.png` (copies from `web/public`), `src/main.tsx`, `src/index.css`, `src/styles/theme.css` (copy of `web/src/styles/theme.css`), `src/lib/errors.ts`, `src/lib/api-client.ts`, `src/lib/session.ts`, `src/app/providers.tsx`, `src/app/routes.tsx`, `src/app/RequireAdmin.tsx`, `src/screens/LoginScreen.tsx`, `src/test/setup.ts`, `src/test/msw.ts`, `src/test/render.tsx`
- Test: `admin/src/lib/api-client.test.ts`, `admin/src/lib/session.test.ts`, `admin/src/screens/LoginScreen.test.tsx`
- Modify: root `.gitignore` if `admin/node_modules`/`admin/dist` aren't covered.

**Interfaces:**
- Produces:
  - `ApiError(status: number, code: string, message: string)` in `lib/errors.ts`.
  - `createApiClient({ baseUrl, session, fetchImpl? }): AdminApi` with `get<T>(path, schema, query?)`, `getPage<T>(path, item, query?) → { items: T[]; pagination: PageMeta }`, `send<T>(method: 'POST'|'PUT', path, body, schema)`, `post(path): Promise<void>` (204). Unwraps `{ success, data, pagination }`, maps the error envelope to `ApiError`, sends `Authorization: Bearer`, and on 401 calls `session.expire()`.
  - `AdminSession` in `lib/session.ts`: `get(): { token: string|null; admin: { id; email }|null; expired: boolean }`, `subscribe`, `signIn(token, admin)`, `signOut()`, `expire()`; persists to `sessionStorage` key `budtale.admin.token` (token + admin JSON); `useAdminSession()` hook.
  - `VITE_API_URL` (default `http://localhost:3000/api/v1`).
  - Routes: `/login`; everything else behind `RequireAdmin` (redirects to `/login` when no token).

- [ ] **Step 1: Scaffold** the files above (no screens beyond Login), `npm install` in `admin/`, `npx tsc -b` — Expected: clean.
- [ ] **Step 2: Write the failing tests:**
  - api-client: unwraps data; maps `{ success:false, error:{ code:'ADMIN_LOGIN_FAILED' } }` with 401 to `ApiError` code `ADMIN_LOGIN_FAILED` and calls `session.expire()`; sends the bearer token; `getPage` returns items + pagination.
  - session: `signIn` survives a new store over the same storage; `expire()` clears and sets `expired: true`; `signOut()` clears with `expired: false`.
  - LoginScreen: typing email + password and submitting posts to `/admin/auth/login` and lands on `/` ("Dashboard" heading from a stub route); a 401 shows "Email or password is not right"; a 429 shows "Too many tries. Wait 15 minutes and try again."; with `expired: true` it shows "Your admin session ended. Sign in again." (Review Focus 4).
- [ ] **Step 3: Run** `cd admin && npx vitest run` — Expected: FAIL.
- [ ] **Step 4: Implement** the client, session and LoginScreen (Budtale icon, "Budtale admin" title, email + password fields, one button "Sign in"; disabled while sending).
- [ ] **Step 5: Run** `npx vitest run`, `npx tsc -b`, `npm run lint` — Expected: all pass, clean.
- [ ] **Step 6: Commit** `feat(admin-site): skeleton and sign-in`.

---

### Task 5: Layout and dashboard

**Files:**
- Create: `admin/src/app/Layout.tsx` (side navigation: Dashboard, Gardeners, Audit log; signed-in email; "Sign out"), `admin/src/screens/DashboardScreen.tsx`, `admin/src/lib/schemas.ts` (zod for every admin response from Tasks 2–3), `admin/src/lib/format.ts` (`formatDate(iso: string): string` as "7 Dec 2026", `formatAgo(iso: string|null, now: Date): string` as "never", "today", "3 days ago")
- Test: `admin/src/screens/DashboardScreen.test.tsx`, `admin/src/lib/format.test.ts`

**Interfaces:**
- Consumes: `GET /admin/dashboard` shape (Task 3); `AdminApi`, `AdminSession` (Task 4).
- Produces: `schemas.ts` exports `dashboardSchema`, `adminUserRowSchema`, `adminUserDetailSchema`, `adminAuditItemSchema` matching Tasks 2–3 exactly.

- [ ] **Step 1: Write the failing tests:** dashboard shows each number with its label ("Gardeners 3", "New this week 2", "Active this week 1", "Waiting to be deleted 1", "Plants growing 2", "Scans this week 1", "Plant chat on 1", "Chat messages today 2"); a server error shows an error state with "Try again" that refetches; "Sign out" clears the session and lands on `/login`. Format: `formatAgo(null)` → "never"; same day → "today"; 3 days earlier → "3 days ago".
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** vitest, tsc, lint — Expected: pass.
- [ ] **Step 5: Commit** `feat(admin-site): layout and dashboard`.

---

### Task 6: Gardeners list and one gardener

**Files:**
- Create: `admin/src/screens/UsersScreen.tsx` (route `/users`, search box, table, Previous/Next with "Page 2 of 5"), `admin/src/screens/UserDetailScreen.tsx` (route `/users/:userId`), `admin/src/ui/ConfirmButton.tsx` (button that asks "Are you sure?" inline with Confirm/Cancel; no browser dialogs)
- Test: `UsersScreen.test.tsx`, `UserDetailScreen.test.tsx`

**Interfaces:**
- Consumes: Task 2 routes and schemas from Task 5.

- [ ] **Step 1: Write the failing tests:**
  - list: rows show name, email, district, joined, last seen, "Chat on"/"Chat off"; typing "mali" requests `q=mali` (debounced 300 ms, page reset to 1); Next requests `page=2`; empty result shows "No gardeners match"; null email/name show "No email"/"No name" (Review Focus 5); clicking a row opens `/users/:id`.
  - detail: shows every detail field (plants "2 growing, 1 ended", paid status "Free" or "Premium until 7 Dec 2026", deletion "Due 7 Jan 2027" or "No"); "Turn plant chat on" → confirm → `PUT .../plant-chat {enabled:true}` and the page shows "Chat on"; "Sign out everywhere" → confirm → `POST .../sign-out` and a note "Signed out on every device"; Cancel sends nothing; 404 shows "No such gardener".
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** (TanStack Query; invalidate the detail and list after a change).
- [ ] **Step 4: Run** vitest, tsc, lint — Expected: pass.
- [ ] **Step 5: Commit** `feat(admin-site): gardeners list and gardener page`.

---

### Task 7: Audit log screen

**Files:**
- Create: `admin/src/screens/AuditScreen.tsx` (route `/audit`; filter select "All admin actions" + the three actions in plain words: "Admin signed in", "Plant chat changed", "Gardener signed out"; table of time, action, admin, target, details)
- Test: `AuditScreen.test.tsx`

**Interfaces:**
- Consumes: `GET /admin/audit` (Task 3), `adminAuditItemSchema` (Task 5).

- [ ] **Step 1: Write the failing tests:** lists items newest first with plain-word actions; a plant chat change shows details "Turned on" / "Turned off" from `snapshot.enabled`; a `user` target links to `/users/:id`; choosing a filter requests `action=PLANT_CHAT_ACCESS_CHANGED&page=1`; paging works like the users list; null `admin_email` shows "Removed admin".
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** vitest, tsc, lint — Expected: pass.
- [ ] **Step 5: Commit** `feat(admin-site): audit log`.

---

### Task 8: Hosting and deploy notes

**Files:**
- Create: `admin/vercel.json` (framework vite, SPA rewrite to `/index.html`, headers: `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://bagicha-api.onrender.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'`, `X-Robots-Tag: noindex, nofollow`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`)
- Create: `admin/.env.production` with `VITE_API_URL=https://bagicha-api.onrender.com/api/v1`
- Modify: `docs/deploy.md` ("Admin accounts and plant chat access": the console address, deploy command `cd admin && vercel deploy --prod --scope ray-play-labs`, and the one-time `WEB_ORIGINS` addition of `https://budtale-admin.vercel.app` on Render by the owner)
- Test: `admin/src/hosting.test.ts`

- [ ] **Step 1: Write the failing test** (reads files from disk like `web/src/ui/brand.test.tsx`): `vercel.json` has the CSP with `frame-ancestors 'none'` and `connect-src` naming the API, and `X-Robots-Tag` noindex; `index.html` has the robots meta; `.env.production` points at the Render API; no file under `admin/src` imports from `web/` (scan for `'../../web` / `/web/src`).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Add the files and the deploy notes.** `npm run build` in `admin/` — Expected: `dist/` builds.
- [ ] **Step 4: Run** `npx vitest run` — Expected: pass.
- [ ] **Step 5: Commit** `chore(admin-site): hosting headers and deploy notes`.

Deploying (migration `20261208100000_user_last_seen` on Neon → push + Render → first `vercel deploy` of `admin/` creating project `budtale-admin` → owner adds the origin to `WEB_ORIGINS`) happens only on the owner's say-so, after the final review.
