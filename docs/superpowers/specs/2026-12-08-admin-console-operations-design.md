# Budtale admin console, Phase 3: operations

Status: approved by owner in conversation 2026-12-08 ("b", then "yes" to the design).
Builds on `2026-12-07-admin-console-design.md` (Phase 1). Everything there about
sign-in, hosting, look, English-only text and the coding standard still holds.

## Why

The owner pays for Gemini and wants to see what drives the bill before it arrives.
They also want to see whether reminders actually go out (Render's free plan sleeps,
so scheduled reminders get missed) and which accounts are waiting to be erased.

## Goals

- **AI use:** every Gemini request is recorded from now on, with its feature, model,
  tokens, outcome, duration and time. The console shows the last 30 IST days: calls,
  tokens and estimated cost per day, split by feature, plus totals for today, 7 days
  and 30 days and the failed calls.
- **Reminders:** the last 30 IST days, morning and evening counts per day, from
  `reminder_sends`. Days with none are shown, so gaps are visible.
- **Deletion queue:** accounts with `deletion_due_at` set, soonest due first, with
  email, name, requested and due dates, and a View button to the gardener's page.
- A new side-menu item **Operations** holding the three sections.

## Non-goals

- App version on phones: it needs an app update first (outline item, later).
- Per-gardener AI use, alerts and budgets.
- Changing what reminders or erasure do.

## Anti-goals

- Storing any prompt, reply, image or who asked. A record is numbers and labels only.
- A failure to record breaking a gardener's request: recording is best-effort,
  logged on failure, never thrown.

## Approaches

- **A. Record inside the Gemini provider (chosen).** `GeminiProvider` is the one
  place the app talks to Gemini, so every feature is covered, including any added
  later. Each `generateContent` request is one record. A plant-chat reply that needs
  a follow-up request makes two records.
- **B. Record at each feature (scan, identify, Ask AI, chat).** Four copies, and a
  fifth feature would be easy to miss. Ruled out.
- **C. Count rows already stored (diagnosis sessions, chat replies).** Misses
  identification and Ask AI and has no tokens. Ruled out by the owner ("b").

## Recording

- New table `ai_calls`: `id`, `feature` (`identify` | `diagnose` | `ask_ai` |
  `plant_chat`, the existing `AiFeature`), `model`, `input_tokens`, `output_tokens`,
  `thinking_tokens`, `outcome` (`ok` | `error` | `invalid_response`, matching the
  existing metric), `duration_ms`, `created_at`. Index on `created_at`.
- Tokens come from Gemini's `usageMetadata` (`promptTokenCount`,
  `candidatesTokenCount`, `thoughtsTokenCount`), or 0 when absent (for example on an
  error).
- Thinking tokens are billed as output, so cost = input × input price + (output +
  thinking) × output price.
- Rows older than 180 days are deleted by a daily job on the existing BullMQ
  scheduler pattern (as account erasure does). *(Claude's call.)*

## Cost

- Prices are Render settings, in US dollars per million tokens:
  `GEMINI_PRICE_INPUT_PER_M` and `GEMINI_PRICE_OUTPUT_PER_M`. When either is unset,
  the API returns cost as null and the console shows tokens only. *(Claude's call:
  prices change, so they don't belong in code; Google bills in dollars.)*
- The estimate uses today's prices for every day shown, and the page says so.

## Backend

Under `/api/v1/admin/operations`, admin-guarded, read-only:

| Route | Returns |
|---|---|
| `GET /ai` | `days` (30, newest first): IST date, and per feature calls, failed, tokens (input, output, thinking) and cost; `totals` for today, 7 and 30 days; `priced: boolean` |
| `GET /reminders` | `days` (30, newest first): IST date, morning, evening |
| `GET /deletions` | accounts due for erasure, soonest first: id, email, name, requested_at, due_at |

Days run on IST, like reminders.

## Constraints

- Deploy order: Neon migration first (new table), then backend (Render), then the
  admin site (Vercel). No catalogue push.
- The app and backend keep working if recording fails or the admin site is down.

## Left to the builder

- Module placement: the recording lives with the AI module. Admin reads the table
  through its reporting repository, as it already does for users and plants.
- Page layout, in the style of the redesigned pages: stat tiles for totals, tables
  per day.
- How the 180-day clean-up is scheduled, following the erasure job's pattern.
