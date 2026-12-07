# Plant chat: an AI helper that remembers and follows up

Status: approved by owner 2026-12-07, chat only. Payments are deferred to a later
project; this build only has to leave room for them (see "Access").

## Why

In December 2026 the owner's mandarin had gummosis. Budtale couldn't help, so the
owner treated it with a long Gemini chat: photo after photo, the diagnosis moved
from "gummosis" to "borer plus fungal rot", each step came with a check ("the wire
meets firm wood", "the blade comes out silver"), and Gemini caught a real mistake
(Bordeaux paste still acidic on the first blade test).

What Gemini could not do is anything after the paste went on. Nothing reminds the
owner to check for fresh gum in a week or to put on a second coat, nothing asks
"better, same or worse?", and none of it is on the mandarin's story. The photos
and the diagnosis live in a Gemini chat.

Plant chat brings that live help into Budtale, tied to one plant, and adds what
Budtale is good at: reminders, push notifications and the plant's story.

## Goals

1. Chat with an AI about one plant, with text and photos, in the same back-and-forth
   style as the owner's Gemini chat.
2. The AI already knows the plant: kind, species and variety, age, district,
   this month's weather, its care calendar, open tasks, past diagnoses and recent
   journal entries. The gardener never retypes "a 2024 mandarin in Nagpur".
3. The AI can propose follow-ups (reminders/tasks), a story entry and a diagnosis.
   Each shows in the chat as a **card**; nothing is saved until the gardener taps
   to accept.
4. Accepted reminders go into the existing task list and push notifications. A
   reminder made by the chat shows a "Back to chat" link on its task card, so the
   gardener can return, send a new photo and continue where they left off.
5. The AI replies in whatever language the gardener writes in (Hindi, English,
   Hinglish, or any other).
6. It will be a paid feature. **This build has no payments**: access comes from an
   allow-list, through one check that payments can later feed (see "Access").

## Non-goals

- Replacing the source-checked care calendars. They stay exactly as they are; the
  chat sits alongside them.
- A general chatbot. The chat is always about one plant in the gardener's garden
  (gardening questions only).
- Live voice, video or a camera stream.
- Letting outside apps connect to Budtale (that would be the case for MCP; see
  "Calls I made").

## Anti-goals (a failure even if it works)

- The AI writes to the task list, story or diagnoses **without** the gardener's tap.
- A chemical is recommended without a dose and without "check the label"; or, on
  a plant you eat, without the waiting period before harvest.
- The chat's advice is presented as checked or approved by Budtale.
- A free user, or a runaway loop, runs up the Gemini bill.
- A photo or chat survives account deletion.

## Decisions the owner made (2026-12-07)

- **An in-app chat with an LLM.** Gemini to start (Scan already uses it); "Gemini
  or any other LLM" is acceptable.
- **AI advice is accepted as AI advice.** The owner's reasoning: they use Gemini
  anyway, and some advice beats none. This is a deliberate exception to the
  "every care fact is source-checked" rule, **for the chat only**. The app must
  say plainly that this is AI advice that can be wrong.
- **Follow-ups as reminders and notifications**, with a way back to the chat "if
  anything is off".
- **The AI can create reminders and tasks**, shown as **cards** the gardener
  accepts. It never adds them on its own.
- **Any language the user types in.**
- **Paid feature.**

## How it works

### Starting a chat

- On each plant's page: an "Ask about this plant" button (wording to be
  settled in Stitch). It opens that plant's chat, continuing the latest one.
- On a Scan diagnosis result: "Discuss this". It opens a chat for that plant
  with the diagnosis (issue, severity, steps) already in it as the first turn, so
  the AI picks up from there. Scan does not keep its photo on the server, so the
  app attaches the photo it still holds from the scan to that first turn (it is
  uploaded then, like any chat photo); if the app no longer has it, the turn is
  text only.
- A user without access doesn't see the buttons at all (no upgrade screen until
  payments exist).

### In the chat

- A message list with the gardener's text and photos and the AI's replies.
  Up to 3 photos per message (the owner's chat often referenced several).
- The AI is given a fixed set of **tools** it may call:
  - `get_plant_context`: the plant's details, care calendar and open tasks, last
    diagnoses and recent journal entries (the server may simply send this up
    front instead; builder's choice).
  - `propose_reminder`: title, date (and optional time slot), short why/how,
    task type (usually INSPECT or TREAT).
  - `propose_story_entry`: what was done, as a TREATMENT or NOTE journal entry,
    with at most one photo from this chat (a journal entry holds one photo today).
  - `propose_diagnosis`: issue type, severity, a one-line summary. Accepting it
    saves a diagnosis outcome and its story entry so it shows in Recent
    diagnoses, but **no tasks**: unlike Scan's save (`finalize()`, which adds up to
    5 tasks), follow-ups from the chat only come from reminder cards the gardener
    accepts. This needs a save path that skips task creation.
  Proposals are only ever **proposals**: the server stores them and the screen
  shows them as cards.
- A card shows exactly what will be saved, for example:

  > **Reminder** · Check the wound for fresh gum
  > Mandarin · Sun 14 Dec · morning
  > [Add reminder] [Change] [No]

  *Change* lets the gardener edit the title and date (today up to a year ahead)
  before adding. *No* dismisses it. A card's state (pending / added / dismissed) is kept, so reopening the chat
  shows what was accepted.
- A constant line under the input: "AI advice, can be wrong. Check labels before
  using any chemical."

### Rules the AI is given (system prompt)

- Talk only about this plant and gardening; stay practical, step by step, with a
  check for each step where one makes sense (as Gemini did).
- Organic or simple methods first; when naming a chemical, give the product type,
  the dose, "check the label", and for anything edible the days to wait before
  harvest.
- Never claim a source or that Budtale checked the advice.
- Ask for a photo when one would settle the question.
- Reply in the language and script the gardener used.
- Propose follow-ups with tools instead of telling the gardener to remember
  things; propose a story entry when a treatment has actually been done.

### After the chat

- An accepted reminder becomes a normal task (new task source `AI_CHAT`, with the
  proposal id as `source_key`, so accepting twice can't make two), linked to the
  chat. It shows in This week, the plant's tasks and the push reminder digest
  like any other task; its task card carries a "Back to chat" link. The push
  digest keeps opening `/tasks`, as today; no per-task screen is added.
- An accepted story entry shows on the plant's story with its photo, with a link
  to the chat.
- An accepted diagnosis shows in the story and in Scan's Recent diagnoses.
- The full chat stays under the plant; the plant page lists past chats (newest
  first, by date and first line).
- Chats work for every kind of plant (trees, crops, flowers) while it is growing.
  Once a plant has ended, its chats stay readable but no new messages can be sent.
- If access is removed, past chats stay readable; sending messages and accepting
  cards need access again.

## Constraints

- Server: NestJS + Prisma on Render; web: React + Capacitor (Android). Follow
  `docs/coding-principles.md` and its §8 checklist; test-first.
- Name the new module, tables and routes `plant-chat` / `PlantChat…`: a `chat`
  module already exists for person-to-person messages (`Message`,
  `Conversation`, `/chat/...`).
- Reuse `AiProvider` / `GeminiProvider` (model from `GEMINI_MODEL`, key from
  `GEMINI_API_KEY`). Today it only has `generateJson` (one prompt, one image, no
  history, no tools, 30 s timeout); add a chat-with-tools method to it rather
  than a second Gemini client, and teach `FakeAiProvider` to script tool calls
  for tests. Add `plant_chat` to the `AiFeature` union for metrics.
- The AI's context starts from `getContextForAi` (`plant-record.service.ts`:
  plant, location, season, journal entries, diagnoses), plus open tasks and this
  month's weather.
- Photos go through the existing media module (re-encoded, stripped, private,
  presigned reads), like journal photos.
- Access is checked on the server for every chat call, not only in the UI (see
  "Access").
- New UI strings are English-only until the owner approves Hindi
  (`HINDI_PENDING_REVIEW`). The AI's own replies follow the gardener's language.
- Account deletion must delete chats and proposals: add `deleteMany` calls in
  `account-erasure/account-eraser.repository.ts` ahead of the plant rows. Chat
  photos under a new media prefix are wiped automatically, because
  `removeOwnerMedia` loops over `MEDIA_PREFIXES`.
- Schema changes need a Neon migration before the push (deploy order in
  memory: migrate → push → web).
- Screens are designed in Stitch first and match the current density rules.

## Calls I made (owner can overrule)

- **Tools via Gemini function calling, not MCP.** MCP is for letting separate
  apps talk to a tool server. Here our own server is the only client, so giving
  Gemini the tools directly does the same job with fewer moving parts.
- **One plant per chat.** It keeps the context small and lets reminders and
  story entries attach cleanly.
- **Same card pattern for story entries and diagnoses** as for reminders.
- **Limits, until payment data says otherwise:** 40 messages a day per user (the
  day runs midnight to midnight India time), 3 photos per message. Every message
  the gardener sends counts, photo-only included; a reply that failed on the AI
  side does not. At the cap the chat says when it opens again. This is a new
  per-day counter; the existing `ai` rate limit stays as burst protection. Long
  chats send the latest turns plus a short running summary of earlier ones, so
  cost per message stays flat.
- **No streaming.** The reply appears whole, with a "thinking" indicator; the
  chat call gets a longer timeout (about 60 s) than the JSON calls.
- **Access, built so payments can slot in later:** one server function,
  `canUsePlantChat(user, now)`, is the only place that decides. In this build it
  returns true when the user's id is in the server setting
  `PLANT_CHAT_ALLOWED_USERS` (owner's account plus anyone the owner adds). When
  payments come, that function gains `|| isPremium(user, now)` (or a per-feature
  entitlement) and nothing else changes. The user profile the app already loads
  gains a `features: { plant_chat: boolean }` field computed from it, so the app
  shows or hides the buttons without knowing why. The daily limit is read from
  one place too, so a paid tier can raise it later.

## Deferred (later project)

- **Payments.** The server already has a premium tier and a Razorpay
  order/webhook flow (₹299/month, ₹2,999/year), but Google Play normally requires
  its own billing for digital features sold inside an Android app (India also
  allows an alternative billing option, with conditions). Which way, the price,
  and whether chat is part of premium or an add-on are decided then.

## Left to the builder

- Data model (for example a chat thread per plant, turns, proposals with status),
  route names, and whether context is sent up front or via a tool.
- Whether to stay on `@google/generative-ai` or move to Google's newer SDK, as
  long as the provider interface hides it and the fake provider supports tests.
- Streaming the AI's reply versus showing it when complete.
- How the running summary is produced and stored.
- Exact card layouts, within the Stitch design the owner approves.
