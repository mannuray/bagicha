# Admin console Phase 3 (operations) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Record every Gemini request, and show AI use with estimated cost, reminders per day and the deletion queue on a new Operations page.

**Architecture:** A new `ai_calls` table, written best-effort by `GeminiProvider` through an `AiCallLog` repository in the AI module. A daily BullMQ job prunes rows older than 180 days. Admin reads `ai_calls`, `reminder_sends` and `users` through `AdminInsightsRepository` and serves `/admin/operations/*`. The admin site adds an Operations page.

**Tech Stack:** NestJS + Prisma + BullMQ (Jest unit and e2e), React 19 + TanStack Query + zod 4 (Vitest + MSW).

**Spec:** `docs/superpowers/specs/2026-12-08-admin-console-operations-design.md`

## Global Constraints

- A record holds no prompt, reply, image or user: only feature, model, tokens, outcome, duration, time.
- Recording never throws into a gardener's request; a failed write is logged at warn and dropped.
- Days are IST days (`istDayStart` from `common/time`).
- Prices: env `GEMINI_PRICE_INPUT_PER_M`, `GEMINI_PRICE_OUTPUT_PER_M` (USD per million tokens, optional, numeric); when either is missing, every cost is `null` and `priced: false`.
- Cost = input × input price + (output + thinking) × output price, divided by 1,000,000.
- Admin routes are read-only and admin-guarded. English-only new strings. A View button per row that opens a page; no clickable rows.
- Migrations: hand-written SQL under `backend/prisma/migrations/<timestamp>_ai_calls/`; checked with `prisma migrate diff --from-url <test db> --to-schema-datamodel prisma/schema.prisma` after e2e global setup applied it. Never improvise a shadow database URL.
- `docs/coding-principles.md` §8; test-first; other modules only through their `index.ts`.

## Review Focus

- A Gemini response without `usageMetadata`, or a failed call: recorded with 0 tokens and the right outcome, and the gardener still gets the original result or error. Covered in Task 1.
- The record write rejecting (DB down): the AI result is still returned. Covered in Task 1.
- A day with no AI calls or no reminders within the 30 days: present with zeros, not missing. Covered in Task 3.
- Prices unset or only one set: `priced: false`, costs null, no NaN. Covered in Task 3.
- An IST day boundary: a call at 23:45 IST counts on that IST date, not the UTC one. Covered in Task 3.

---

### Task 1: Record Gemini calls

**Files:**
- Create: `backend/prisma/migrations/20261208200000_ai_calls/migration.sql`, `backend/src/modules/ai/ai-call-log.ts`
- Modify: `backend/prisma/schema.prisma` (model `AiCall`, enum `AiCallOutcome { ok error invalid_response }`, map `ai_calls`, `@@index([created_at])`), `backend/src/modules/ai/gemini.provider.ts`, `ai.module.ts`, `ai/index.ts`
- Test: `backend/src/modules/ai/gemini.provider.spec.ts`

**Interfaces:**
- Produces:
  - `AiCallEntry { feature: AiFeature; model: string; input_tokens: number; output_tokens: number; thinking_tokens: number; outcome: 'ok' | 'error' | 'invalid_response'; duration_ms: number }`
  - `abstract class AiCallLog { record(entry: AiCallEntry): Promise<void>; deleteBefore(cutoff: Date): Promise<number> }` with a Prisma implementation `PrismaAiCallLog`, provided as `AiCallLog`.
  - `GeminiProvider` gains a constructor dependency `AiCallLog` and calls `record` once per `generateContent` request, without awaiting into the result path (`void this.log.record(...).catch(warn)`).
- Rules: tokens from `response.usageMetadata` (`promptTokenCount`, `candidatesTokenCount`, `thoughtsTokenCount`), 0 when absent. A `generateJson` that returns text but fails JSON parsing is `invalid_response`. `not_configured` makes no record (no request was sent).

- [ ] **Step 1: Write failing unit tests** in `gemini.provider.spec.ts` (extend `build()` with a fake `AiCallLog` whose `record` is a `jest.fn()`; let the mocked response carry `usageMetadata`):
  - `records an answered call with its tokens`: `generateJson` with usage `{promptTokenCount: 120, candidatesTokenCount: 30, thoughtsTokenCount: 50}` → `record` called with `{ feature: 'diagnose', model: 'gemini-test', input_tokens: 120, output_tokens: 30, thinking_tokens: 50, outcome: 'ok', duration_ms: expect.any(Number) }`.
  - `records a failed call with no tokens`: `generateContent` rejects → `record` called with `outcome: 'error'` and zeros; the call still rejects with `AI_PROVIDER_ERROR`.
  - `records an unusable answer as invalid_response`: response text `'not json'` → `outcome: 'invalid_response'`.
  - `records each request of a chat reply`: tool-call-only first reply then follow-up → `record` called twice, both `feature: 'plant_chat'`.
  - `still answers when recording fails`: `record` rejects → `generateJson` resolves to the JSON; `logger.warn` called.
  - `records nothing when AI is not configured`.
- [ ] **Step 2: Run** `cd backend && npx jest src/modules/ai/gemini.provider.spec.ts` → the new tests FAIL.
- [ ] **Step 3: Implement** the schema model, the migration SQL (create enum, table, index), `AiCallLog` + `PrismaAiCallLog`, and the provider changes; register in `AiModule` (it needs `PrismaService`, as other repositories get it).
- [ ] **Step 4: Run** the unit tests → PASS; `npx prisma generate`; `npx tsc --noEmit -p tsconfig.json`; `npm run lint`; run any one e2e spec so global setup applies the migration, then `npx prisma migrate diff --from-url "$TESTDB" --to-schema-datamodel prisma/schema.prisma` → "No difference detected."
- [ ] **Step 5: Commit** `feat(ai): record each Gemini call's tokens and outcome`.

### Task 2: Prune old AI call records daily

**Files:**
- Create: `backend/src/modules/ai/ai-call-prune.ts` (service + schedule + processor, following `account-erasure.processor.ts`)
- Modify: `ai.module.ts` (register queue `ai-call-prune`, schedule `{ pattern: '15 4 * * *', tz: 'Asia/Kolkata' }`, scheduler id `ai-call-prune-daily`)
- Test: `backend/src/modules/ai/ai-call-prune.spec.ts`

**Interfaces:**
- Produces: `AiCallPruneService.run(now = new Date()): Promise<{ deleted: number }>` calling `AiCallLog.deleteBefore(addDays(now, -180))`.

- [ ] **Step 1: Write failing test** `deletes records older than 180 days`: fake `AiCallLog` with `deleteBefore` resolving 7; `run(new Date('2026-12-08T00:00:00Z'))` → called with `new Date('2026-06-11T00:00:00Z')`, returns `{ deleted: 7 }`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** service, schedule (upsert on bootstrap) and processor (logs failures with `logJobFailure`).
- [ ] **Step 4: Run** → PASS; tsc, lint; `npm run test:e2e -- --testPathPattern health` boots the app with the new queue.
- [ ] **Step 5: Commit** `feat(ai): prune AI call records after 180 days`.

### Task 3: Admin operations routes

**Files:**
- Create: `backend/src/modules/admin/admin-operations.service.ts`, `views/admin-operations.view.ts`
- Modify: `admin-insights.repository.ts` (`aiCallsSince(since: Date)`, `reminderSendsSince(since: Date)`, `deletionQueue()`), `admin.controller.ts` (`AdminOperationsController`, `admin/operations`), `admin.module.ts`, `backend/src/config/env.validation.ts` (two optional numeric prices)
- Test: `backend/test/e2e/admin-operations.e2e-spec.ts`, `backend/src/modules/admin/views/admin-operations.view.spec.ts`

**Interfaces:**
- Produces:
  - `GET /api/v1/admin/operations/ai` → `{ priced: boolean; totals: { today: Usage; days_7: Usage; days_30: Usage }; days: Array<{ date: 'YYYY-MM-DD'; total: Usage; features: Record<AiFeature, Usage> }> }`, `Usage = { calls; failed; input_tokens; output_tokens; thinking_tokens; cost_usd: number | null }`, 30 days newest first.
  - `GET /api/v1/admin/operations/reminders` → `{ days: Array<{ date; morning: number; evening: number }> }`, 30 days newest first.
  - `GET /api/v1/admin/operations/deletions` → `Array<{ id; email: string | null; name: string | null; requested_at: string | null; due_at: string }>`, soonest first.
- View builders are pure: `toAiUsage(calls, now, prices)`, `toReminderDays(sends, now)`.

- [ ] **Step 1: Write failing tests**:
  - View unit tests: `counts a call at 23:45 IST on that IST date`; `fills days with no calls with zeros (30 days, newest first)`; `prices calls when both prices are set` (1,000,000 input + 500,000 output + 500,000 thinking at 0.30 / 2.50 → cost_usd 2.80); `leaves cost null when a price is missing` (`priced: false`, no NaN); `adds up today, 7 days and 30 days`; reminders `counts morning and evening per IST date and shows empty days`.
  - E2e: seed `aiCall` rows and `reminderSend` rows, and users with `deletion_due_at`; `GET /ai` returns 30 days with today's feature counts; `GET /reminders` today's morning count; `GET /deletions` soonest due first with email and dates, excluding users without `deletion_due_at`; each route 401 for an app user token.
- [ ] **Step 2: Run** `npx jest src/modules/admin/views/admin-operations.view.spec.ts` and `npx jest --config test/jest-e2e.json admin-operations` → FAIL.
- [ ] **Step 3: Implement** repository reads (only the columns needed; AI calls since 30 IST days ago), view builders, service (reads prices via `ConfigService`), controller, env validation.
- [ ] **Step 4: Run** → PASS; tsc, lint; the full e2e suite alone, nothing else on the test DB.
- [ ] **Step 5: Commit** `feat(admin): operations routes for AI use, reminders and deletions`.

### Task 4: Admin site Operations page

**Files:**
- Create: `admin/src/lib/operations-schemas.ts`, `admin/src/screens/OperationsScreen.tsx`, `OperationsScreen.test.tsx`
- Modify: `admin/src/app/Layout.tsx` (side menu item `Operations`, icon `monitoring`, after Plants), `admin/src/app/routes.tsx` (`/operations`), `admin/src/lib/queries.ts`

- [ ] **Step 1: Write failing tests** (MSW):
  - `is in the side menu` (link `Operations` → `/operations`).
  - `shows AI totals and cost per day` (stat tiles "Today", "7 days", "30 days" with calls and "$2.80"; a day row with per-feature counts under labels Scan, Identify, Ask AI, Chat; the note that cost uses today's prices).
  - `shows tokens only when prices are not set` (no "$"; a line saying prices aren't set).
  - `shows reminders per day, with empty days` (a day with 0 and 0 shown).
  - `lists accounts waiting to be erased` (email, due date, link `View <email>` → `/users/<id>`); `says when nobody is waiting` ("Nobody is waiting to be erased").
- [ ] **Step 2: Run** `cd admin && npx vitest run` → new tests FAIL.
- [ ] **Step 3: Implement** in the redesigned style (`Stat`/`Stats`, tables, `ViewLink`), feature labels `identify` → Identify, `diagnose` → Scan, `ask_ai` → Ask AI, `plant_chat` → Chat.
- [ ] **Step 4: Run** vitest, `npx tsc -b`, `npm run lint`, `npm run build` → clean.
- [ ] **Step 5: Commit** `feat(admin-site): operations page`.

### Finish

Whole-branch review (fresh reviewer), one fix pass. Deploy on the owner's say-so: apply the migration on Neon (MCP, plus its `_prisma_migrations` row with the file's sha256), then Render, then Vercel. The owner sets the two price settings on Render when they want cost shown.
