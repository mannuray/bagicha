# Plant chat Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A per-plant AI chat (text + photos) whose suggested reminders, story entries and diagnoses appear as cards the gardener accepts, for allow-listed users only.

**Architecture:** A new backend module `plant-chat` owns three tables (chat, turn, proposal), one access rule and one send pipeline: load plant context → call `AiProvider.chat()` with tools → store the turns and the tool calls as PENDING proposals. Accepting a proposal reuses existing writers (`TaskService.createTasks`, `JournalService.addEntry`, `DiagnosisPipelineService.finalize` with no actions). The web adds a chat screen under the plant, cards, and three entry points.

**Tech Stack:** NestJS 11, Prisma (Postgres), `@google/generative-ai` 0.24 (function calling), React 19 + TanStack Query + zod, Capacitor Android.

**Spec:** `docs/superpowers/specs/2026-12-07-plant-chat-design.md` (approved 2026-12-07, chat only, payments deferred).

## Global Constraints

- Code meets `docs/coding-principles.md`; review against its §8 checklist. Test-first: every step's test is watched failing before code.
- Module, tables and routes are `plant-chat` / `PlantChat…`; the existing `chat` module (person-to-person) is not touched.
- The AI never writes to tasks, journal or diagnoses; only an accept call does.
- Access is decided only by `canUsePlantChat(user, now)`; checked server-side on every plant-chat route.
- Limits: 40 user messages per IST day per user; 3 photos per message; failed AI replies don't count.
- Reminder dates: today (IST) up to 365 days ahead. Accepted reminder: source `AI_CHAT`, `sourceKey` = `chat:<proposalId>`.
- The AI replies in the gardener's language; new UI strings are English-only and listed in `HINDI_PENDING_REVIEW` (`web/src/locales/locales.test.ts`).
- Chats work for every record kind while the plant is growing; an ended plant's chats are read-only.
- Constant disclaimer under the input: "AI advice, can be wrong. Check labels before using any chemical."
- Prisma migrations: create with the project's usual `npx prisma migrate dev --name <name>` against the local Docker DB; never derive a shadow DB URL with sed. Neon is migrated only at deploy, on the owner's say-so.
- Responses are built field by field (no raw rows); new routes are added to `test/e2e/response-allow-list.e2e-spec.ts` and `test/e2e/route-names.e2e-spec.ts` as those specs require.
- No commits to `main` without the owner's go; work on branch `feat/plant-chat`.

## Review Focus

1. A photo key from another user or another media kind is sent in a message → 404/validation error, never fed to the AI (Task 4 test `rejects a photo key that is not the caller's chat upload`).
2. The AI returns a malformed tool call (missing title, date in the past, unknown issue type) → that proposal is dropped and logged, the reply still saves (Task 4 test `drops invalid proposals and keeps the reply`).
3. Accept is tapped twice (double tap, retry after timeout) → exactly one task / entry / diagnosis (Task 5 test `accepting twice saves once`).
4. The AI call fails or times out → the user's message is not saved, the day's count is unchanged, a stable error code reaches the app, and the typed text stays in the input (Task 4 test `a failed reply saves nothing and does not count`; Task 8 test `keeps the draft when sending fails`).
5. The plant ends while a chat is open → sending and accepting return `PLANT_ENDED`, reading still works (Task 4 and Task 5 tests `ended plant is read-only`).

---

### Task 1: Data model, media kind and erasure

**Files:**
- Modify: `backend/prisma/schema.prisma` (new models + `TaskSource.AI_CHAT`)
- Create: `backend/prisma/migrations/<timestamp>_plant_chat/migration.sql` (generated)
- Modify: `backend/src/modules/media/media.config.ts` (`chat: 'chat'` in `MEDIA_PREFIXES`)
- Modify: `web/src/features/journal/media-api.ts` (`MediaKind` gains `'chat'`)
- Modify: `backend/src/modules/account-erasure/account-eraser.repository.ts`
- Test: `backend/test/e2e/account-erasure.e2e-spec.ts`, `backend/src/modules/media/media-key.spec.ts`

**Interfaces:**
- Produces (Prisma): `PlantChat { id, user_id, plant_id (map tree_id), created_at, updated_at, turns, proposals }` (`@@map("plant_chats")`, index `[plant_id, updated_at]`, plant relation `onDelete: Cascade`); `PlantChatTurn { id, chat_id, role PlantChatRole(USER|ASSISTANT), text String, photo_keys String[], created_at }` (`@@map("plant_chat_turns")`, index `[chat_id, created_at]`); `PlantChatProposal { id, chat_id, turn_id, kind PlantChatProposalKind(REMINDER|STORY_ENTRY|DIAGNOSIS), payload Json, status PlantChatProposalStatus(PENDING|ACCEPTED|DISMISSED), result_id String?, decided_at DateTime? }` (`@@map("plant_chat_proposals")`). User turns per day are counted from `PlantChatTurn` joined to chat.user_id, so add index `[user_id, created_at]` on `PlantChat` only if the Task 2 query needs it.
- Produces: media kind `'chat'` (private prefix `chat/`).

- [ ] **Step 1: Failing tests.** In `media-key.spec.ts`: `parseMediaKey('chat/<userId>/<uuid>.jpg')` returns `{ kind: 'chat', … }`. In `account-erasure.e2e-spec.ts`: a user with a plant, a chat, one turn and one proposal is erased → `plantChat`, `plantChatTurn`, `plantChatProposal` counts for that user are 0, another user's chat survives.
- [ ] **Step 2: Run** `cd backend && npx jest src/modules/media/media-key.spec.ts` and `npx jest --config ./test/jest-e2e.json test/e2e/account-erasure.e2e-spec.ts`. Expected: FAIL (unknown kind; `prisma.plantChat` undefined).
- [ ] **Step 3: Implement.** Schema + `npx prisma migrate dev --name plant_chat`; media prefix; erasure deletes proposals, turns, chats (in that order) ahead of `tx.plant.deleteMany`; web `MediaKind`.
- [ ] **Step 4: Run** both again. Expected: PASS. Then `npx tsc --noEmit -p tsconfig.json`.
- [ ] **Step 5: Commit** `feat(plant-chat): tables, chat media kind, erasure`.

### Task 2: Access rule, daily limit and the `features` flag

**Files:**
- Create: `backend/src/modules/plant-chat/plant-chat-access.ts`, `plant-chat-access.spec.ts`
- Create: `backend/src/modules/plant-chat/plant-chat.module.ts`, `index.ts`
- Modify: `backend/src/config/env.validation.ts` (`PLANT_CHAT_ALLOWED_USERS?: string`, comma-separated user ids)
- Modify: `backend/src/modules/user/user-view.ts` (+ caller in `user.service.ts`/controller), `backend/src/common/rate-limit/limits.ts`
- Test: `backend/test/e2e/profile.e2e-spec.ts`

**Interfaces:**
- Produces: `canUsePlantChat(user: Pick<User,'id'>, allowedIds: ReadonlySet<string>): boolean` (pure; payments later add `|| isPremium(user, now)` here). `allowedPlantChatUsers(config: ConfigService): ReadonlySet<string>` (trims, drops blanks).
- Produces: `PLANT_CHAT_DAILY_LIMIT = 40`, `PLANT_CHAT_MAX_PHOTOS = 3`, `PLANT_CHAT_HISTORY_TURNS = 20` exported from `plant-chat-access.ts`.
- Produces: `PlantChatAccess` injectable with `assertCanUse(userId): Promise<void>` (throws `ForbiddenError('PLANT_CHAT_NOT_ALLOWED')`) and `assertUnderDailyLimit(userId, now): Promise<void>` (throws `RateLimitError`-style 429 `PLANT_CHAT_DAILY_LIMIT` with `resets_at` = next IST midnight ISO). Use the existing IST helpers in `common/time`.
- Produces: `UserView.features: { plant_chat: boolean }`.
- Produces: rate-limit bucket `chat: { limit: 60, ttl: HOUR }` (burst guard; the daily cap is separate).

- [ ] **Step 1: Failing tests.** Unit: `canUsePlantChat` true for an id in the set, false otherwise and for an empty set; `allowedPlantChatUsers` parses `" a, ,b "` → `{a,b}`. E2E `profile.e2e-spec.ts`: `GET /api/v1/users/me` returns `features.plant_chat === true` for a user listed in `PLANT_CHAT_ALLOWED_USERS` (set in the test app config) and `false` for another.
- [ ] **Step 2: Run** `npx jest src/modules/plant-chat` and the profile e2e. Expected: FAIL.
- [ ] **Step 3: Implement** as in Interfaces. The daily count is user turns (`role USER`) in the user's chats with `created_at >= IST midnight`.
- [ ] **Step 4: Run** again. Expected: PASS (update `response-allow-list` if it pins the user view).
- [ ] **Step 5: Commit** `feat(plant-chat): access rule, daily limit, features flag`.

### Task 3: `AiProvider.chat()` with tools (Gemini + fake)

**Files:**
- Modify: `backend/src/modules/ai/ai-provider.ts`, `gemini.provider.ts`, `fake-ai.provider.ts`
- Modify: `backend/src/common/observability/metrics.ts` (`AiFeature` += `'plant_chat'`)
- Test: `backend/src/modules/ai/gemini.provider.spec.ts`, `backend/src/modules/ai/fake-ai.provider.spec.ts` (create if absent)

**Interfaces:**
- Produces:
  ```ts
  export interface AiChatTurn { role: 'user' | 'model'; text: string; images?: AiImage[] }
  export interface AiTool { name: string; description: string; parameters: Record<string, unknown> } // JSON schema (OBJECT)
  export interface AiToolCall { name: string; args: Record<string, unknown> }
  export interface AiChatRequest { feature: 'plant_chat'; system: string; turns: AiChatTurn[]; tools: AiTool[] }
  export interface AiChatReply { text: string; toolCalls: AiToolCall[] }
  // on AiProvider:
  abstract chat(request: AiChatRequest): Promise<AiChatReply>;
  ```
- Gemini: `getGenerativeModel({ model, systemInstruction, tools: [{ functionDeclarations }] }, { timeout: 60_000 })`, `generateContent({ contents })`. Collect `functionCalls()` and `text()`. If the reply has calls but no text, send one follow-up with a `functionResponse` per call (`{ shown_to_gardener_as_card: true }`) and take that reply's text; never more than 2 model calls per message. Errors map to the same `UpstreamError` codes as `generateJson`; metrics `aiCall('plant_chat', …)`.
- Fake: deterministic. Reply text `"Fake plant-chat reply."`; if the last user text contains `remind`, also return `propose_reminder` with `{ title: 'Check the wound', due_in_days: 7, type: 'INSPECT', why: 'See if gum returns' }`; if it contains `story`, `propose_story_entry`; if it contains `diagnose`, `propose_diagnosis`. Tests and e2e drive cards through these words.

- [ ] **Step 1: Failing tests.** Gemini (with the existing fake client factory pattern): passes system instruction, tools and history in order; returns text + tool calls; makes a second call only when the first had calls and no text; maps a thrown client error to `AI_PROVIDER_ERROR` and records `aiCall('plant_chat','error')`. Fake: the three trigger words produce the three tool calls.
- [ ] **Step 2: Run** `npx jest src/modules/ai`. Expected: FAIL (`chat` not a function).
- [ ] **Step 3: Implement** per Interfaces.
- [ ] **Step 4: Run** again. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ai): chat with tools for plant chat`.

### Task 4: Send a message (`POST /plants/:plantId/chats/messages`)

**Files:**
- Create: `backend/src/modules/plant-chat/plant-chat.controller.ts`, `plant-chat.service.ts`, `plant-chat.repository.ts`, `plant-chat-prompt.ts` (+ `.spec.ts`), `plant-chat-tools.ts` (+ `.spec.ts`), `plant-chat-view.ts`, `dto/send-message.dto.ts`
- Modify: `backend/src/modules/media/media.service.ts` (+ `readOwnImage`), `backend/src/app.module.ts` (import `PlantChatModule`)
- Test: `backend/test/e2e/plant-chat.e2e-spec.ts` (new)

**Interfaces:**
- Consumes: Task 1 models, Task 2 `PlantChatAccess` + constants, Task 3 `AiProvider.chat`, `PlantRecordService.getContextForAi` / `assertGrowing`.
- Produces route: `POST /api/v1/plants/:plantId/chats/messages`, `@RateLimit('chat')`, `@Idempotent()`, body `{ chat_id?: string; text: string (0–2000, trimmed); photo_keys?: string[] (≤3) }`; text or at least one photo required (`PLANT_CHAT_EMPTY`). Omitted `chat_id` starts a new chat. Returns `PlantChatView`.
- Produces: `MediaService.readOwnImage(key: string, ownerId: string, kind: MediaKind): Promise<AiImage>` — 404 `MEDIA_NOT_FOUND` unless `parseMediaKey(key)` matches owner and kind.
- Produces: `PLANT_CHAT_TOOLS: AiTool[]` with `propose_reminder { title ≤120, due_in_days 0–365 | due_date YYYY-MM-DD, type INSPECT|TREAT|WATER|FEED|PRUNE|OBSERVE, why ≤300 }`, `propose_story_entry { type TREATMENT|NOTE, text ≤1000, photo_key? (one of this chat's keys) }`, `propose_diagnosis { primary_issue DiagnosisIssueType, severity DiagnosisSeverity, summary ≤500 }`; and `parseProposal(call: AiToolCall, ctx: { today: Date; chatPhotoKeys: string[] }): { kind; payload } | null` (null = invalid; reminder payload stored with a resolved `due_date`).
- Produces: `buildPlantChatSystem(context: PlantAiContext, openTasks, today: Date): string` — the rules from the spec's "Rules the AI is given", plus the plant context as compact JSON. Weather: include `seasonal_state` from the context; live forecast is a ruling (below).
- Produces: `PlantChatView { id, plant_id, read_only: boolean, turns: [{ id, role: 'user'|'assistant', text, photos: [{ key, url }], created_at }], proposals: [{ id, turn_id, kind, status, payload, result_id }] }` (photo URLs via `getDownloadUrlFor`).
- Flow: `assertCanUse` → `assertGrowing` (ended → `PLANT_ENDED`) → `assertUnderDailyLimit` → load/verify chat belongs to user+plant (`PLANT_CHAT_NOT_FOUND`) → `readOwnImage` for each new key (kind `chat`) → history = first user turn + last `PLANT_CHAT_HISTORY_TURNS` turns (text only for older turns; images only for the new message) → `ai.chat` → in one transaction: create chat if new, insert user turn, assistant turn, valid proposals. Invalid tool calls are logged (`warn`, name only) and dropped.

- [ ] **Step 1: Failing unit tests.** `parseProposal`: valid reminder resolves `due_date`; past date, >365 days, empty title, unknown type → null; story `photo_key` not in chat → null; diagnosis with unknown issue → null. `buildPlantChatSystem`: contains the plant name, district, "check the label", "same language", and never the user's coordinates.
- [ ] **Step 2: Failing e2e tests** (`AI_PROVIDER=fake`, allow-listed user): `starts a chat and stores both turns`; `a reminder request comes back as a pending card` (text "please remind me"); `rejects a photo key that is not the caller's chat upload` (another user's key, and own `journal/` key) → 404, no turn stored; `drops invalid proposals and keeps the reply` (fake returns a bad call via a test-only trigger word `badtool`); `a failed reply saves nothing and does not count` (fake throws on trigger `fail`); `the 41st message of the IST day is refused with PLANT_CHAT_DAILY_LIMIT`; `not allow-listed → 403 PLANT_CHAT_NOT_ALLOWED`; `ended plant is read-only` → 409/422 `PLANT_ENDED`; `another user's chat_id → 404`.
- [ ] **Step 3: Run** `npx jest src/modules/plant-chat` and `npx jest --config ./test/jest-e2e.json test/e2e/plant-chat.e2e-spec.ts`. Expected: FAIL.
- [ ] **Step 4: Implement** per Interfaces (extend the fake with `badtool`/`fail` triggers).
- [ ] **Step 5: Run** both, plus `response-allow-list` and `route-names` e2e. Expected: PASS.
- [ ] **Step 6: Commit** `feat(plant-chat): send a message with tools and cards`.

### Task 5: Accept or dismiss a card

**Files:**
- Create: `backend/src/modules/plant-chat/plant-chat-proposals.service.ts`, `dto/accept-proposal.dto.ts`
- Modify: `plant-chat.controller.ts`, `plant-chat.module.ts` (import `PlantLedgerModule`, `DiagnosisModule`)
- Modify: `backend/src/modules/plant-ledger/domain/task-view.ts` (+ `chat_id`)
- Test: `backend/test/e2e/plant-chat.e2e-spec.ts`, `backend/src/modules/plant-ledger/domain/task-view.spec.ts`

**Interfaces:**
- Produces routes: `POST /api/v1/plant-chats/:chatId/proposals/:proposalId/accept` body `{ title?: string ≤120; due_date?: YYYY-MM-DD }` (edits only for REMINDER; date range as Global Constraints → `PLANT_CHAT_DATE_OUT_OF_RANGE`); `POST …/dismiss`. Both return the updated proposal view; `@Idempotent()`.
- Accept REMINDER → `TaskService.createTasks(userId, plantId, [{ type, priority: MEDIUM, title, reason: why, source: AI_CHAT, sourceKey: 'chat:'+proposalId, dueDate, metadata: { chat_id } }])`.
- Accept STORY_ENTRY → `JournalService.addEntry(userId, plantId, { type, content: text, metadata: { photo_key?, chat_id } })`. The photo key is a `chat/` key: confirm the journal read path signs any own key; if it only accepts `journal/`, copy is out of scope — store the key and make the story view sign `chat/` keys too (ruling if needed).
- Accept DIAGNOSIS → `DiagnosisPipelineService.finalize(userId, { subject_type: TREE, subject_id: plantId, primary_issue, severity, reasoning_summary: summary, recommended_actions: [], needs_follow_up: false })` — creates no tasks.
- In all three: one transaction marks the proposal `ACCEPTED`, `result_id`, `decided_at`; a proposal not `PENDING` returns its current state unchanged (no second write). Access + `assertGrowing` first.
- Produces: task view field `chat_id: string | null` (from `metadata.chat_id` when `source === AI_CHAT`).

- [ ] **Step 1: Failing tests.** e2e: `accepting a reminder card adds one AI_CHAT task with chat_id`; `Change: edited title and date are used`; `a date beyond 365 days is refused`; `accepting twice saves once`; `a story card adds a TREATMENT entry`; `a diagnosis card adds an outcome and no tasks` (task count unchanged; `GET /diagnosis/outcomes` lists it); `dismiss marks it dismissed and saves nothing`; `ended plant is read-only` for accept. Unit `task-view.spec.ts`: `chat_id` set for AI_CHAT with metadata, null otherwise.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** them + full `npx jest` unit suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(plant-chat): accept or dismiss cards`.

### Task 6: Read chats

**Files:**
- Modify: `plant-chat.controller.ts`, `plant-chat.repository.ts`, `plant-chat-view.ts`
- Test: `backend/test/e2e/plant-chat.e2e-spec.ts`

**Interfaces:**
- Produces routes: `GET /api/v1/plants/:plantId/chats` → `{ items: [{ id, first_text (≤80 chars), updated_at }] }` newest first, max 20; `GET /api/v1/plant-chats/:chatId` → `PlantChatView` (`read_only` true when the plant has ended or the user lost access).
- Reading needs ownership only (not access or a growing plant), so past chats stay readable.

- [ ] **Step 1: Failing e2e:** `lists a plant's chats newest first`; `opens a chat with signed photo URLs and its cards`; `another user's chat is 404`; `after the plant ends the chat opens read-only`; `after access is removed the chat still opens, read_only`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the plant-chat, allow-list and route-names e2e. Expected: PASS.
- [ ] **Step 5: Commit** `feat(plant-chat): list and open chats`.

### Task 7: Chat screen design in Stitch — owner gate

- [ ] **Step 1:** Generate "Plant chat – 3 options" in Stitch project `7116397477334778532`, design system `assets/0e992e63a5094294b08d7229ef1c090a`, mobile, current density rules: slim top bar with plant name, message list (gardener bubbles right, AI left, photos inline), a reminder card (title, plant · date, Add reminder / Change / No), a story-entry card and a diagnosis card, input with photo button + send, disclaimer line, "thinking" state.
- [ ] **Step 2:** Show the options to the owner; **stop until they pick.** Record the pick in the ledger.

### Task 8: Web API, schemas and the chat screen

**Files:**
- Create: `web/src/features/plant-chat/` — `schemas.ts`, `api.ts`, `PlantChatScreen.tsx`, `ProposalCard.tsx`, `ChatComposer.tsx`, `index.ts`, `plant-chat.test.tsx`
- Modify: `web/src/app/routes.tsx` (`/plants/:id/chat`, `/plants/:id/chat/:chatId`), `web/src/lib/query-keys.ts`, `web/src/features/auth/schemas.ts` (`features: { plant_chat: boolean }`, default `{ plant_chat: false }` for older servers), `web/src/locales/en.json`, `web/src/locales/locales.test.ts`

**Interfaces:**
- Consumes: Task 4–6 routes and views; `usePhotoUpload('chat')`; `usePreviewUrl`.
- Produces hooks: `usePlantChat(chatId)`, `usePlantChats(plantId)`, `useSendChatMessage(plantId)`, `useAcceptProposal(chatId)`, `useDismissProposal(chatId)`; query keys `plantChats.list(plantId)`, `plantChats.detail(chatId)`. Accepting a reminder invalidates the task queries; a diagnosis invalidates `diagnoses.recent`.
- Screen: as the Stitch pick. `/plants/:id/chat` with no chat id starts fresh; after the first send it replaces the URL with the new chat id. Optional router state `{ seed: { text: string; photo?: File } }` pre-fills the composer (used by Task 9).
- Errors via `messageFor`: `PLANT_CHAT_DAILY_LIMIT` shows "You've used today's 40 messages. Chat opens again at midnight."; `PLANT_ENDED`/`read_only` hides the composer and card buttons.

- [ ] **Step 1: Failing tests** (MSW, `onUnhandledRequest: 'error'`): `shows the turns and the disclaimer`; `sends text and up to 3 photos, showing a thinking state`; `keeps the draft when sending fails`; `a reminder card: Add reminder accepts it and shows Added`; `Change edits title and date before adding`; `No dismisses it`; `daily limit shows the reset message`; `read-only chat has no composer and no card buttons`; `a 4th photo cannot be added`.
- [ ] **Step 2: Run** `cd web && npx vitest run src/features/plant-chat`. Expected: FAIL.
- [ ] **Step 3: Implement**; new strings English-only, added to `HINDI_PENDING_REVIEW`.
- [ ] **Step 4: Run** the full `npx vitest run`, `npx tsc -b`, `npm run -s lint`. Expected: all pass, lint warnings only pre-existing.
- [ ] **Step 5: Commit** `feat(web): plant chat screen and cards`.

### Task 9: Entry points

**Files:**
- Modify: `web/src/features/biography/PlantDetailScreen.tsx` (button "Ask about this plant" + past chats, only when `user.features.plant_chat`), `web/src/features/scan/DiagnoseResultScreen.tsx` ("Discuss this" when a plant was chosen and access is on), `web/src/features/tasks/TaskCard.tsx` ("Back to chat" when `task.chat_id`), `web/src/features/tasks/schemas.ts` (`chat_id: z.string().nullable().default(null)`)
- Test: the existing tests for those screens (`biography`, `scan.test.tsx`, `tasks` tests)

**Interfaces:**
- Consumes: Task 8 routes and hooks; `usePlantChats`.
- "Discuss this" navigates to `/plants/:plantId/chat` with `seed.text` = "Scan said: <issue label>, <severity>. <steps joined>" and `seed.photo` = the scan's photo if the result screen still holds it.

- [ ] **Step 1: Failing tests:** plant page shows the button and past chats when the flag is on, neither when off; Discuss this navigates with the seed; a task card with `chat_id` links to `/plants/<plant>/chat/<chat>`, without it no link.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** full web suite, tsc, lint. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): plant chat entry points`.

### Task 10: Prove it on the phone

- [ ] **Step 1:** Full backend unit + e2e (`npx jest`, `npx jest --config ./test/jest-e2e.json`) and web suites green; note any known flaky specs by name.
- [ ] **Step 2:** Run the backend locally with real Gemini only if the owner agrees to the cost; otherwise `AI_PROVIDER=fake`. Build the debug APK pointed at that server, install on the Note 8 Pro, walk: plant page → chat → photo → reminder card → Add → task shows on This week with Back to chat. Screenshot for the owner.
- [ ] **Step 3:** Write the deploy notes (Neon migration first, then `PLANT_CHAT_ALLOWED_USERS` set on Render by the owner, then backend, then app update) in the final message. Deploying is the owner's call.

## Rulings made while planning

- **Running summary deferred.** The spec leaves how to summarise to the builder; v1 sends the first user turn plus the last 20 turns, which already keeps cost per message flat. A summary can replace the middle later. Cost if wrong: very long chats lose mid-chat detail.
- **Live forecast not in the context in v1.** `getContextForAi` already carries the seasonal state; the forecast needs a grid-cell lookup and Redis, so it is left out until the chat shows it is missed. Cost if wrong: the AI can't say "rain on Thursday, wait to paint".
- **Diagnosis cards reuse `finalize()`** with `recommended_actions: []` and `needs_follow_up: false`, which already creates no tasks; no new save path is needed.
- **`chat` rate-limit bucket (60/hour)** instead of the shared `ai` bucket (20/hour), which a normal back-and-forth would exhaust and which also guards Scan.
