---
name: create-tutorial
description: Turn a user flow of this app into a narrated tutorial video. Reads the frontend and backend code behind the flow, writes an @tutorial Cucumber scenario whose narration is grounded in that code (plus any steps/page objects it needs), runs it as a normal e2e test, then builds the .mp4 (ElevenLabs voice-over) and .vtt captions into the docs site with dude tutorials.
disable-model-invocation: false
allowed-tools: "Read Write Edit Glob Grep Bash(dude *) Bash(pnpm *) Bash(find *) Bash(cat *) Bash(grep *) Bash(ls *)"
---

# Create Tutorial

A tutorial is an **ordinary e2e scenario** in `e2e/features/`, tagged `@tutorial`, with
narration steps between the real steps:

```gherkin
@tutorial
Feature: Inviting a teammate

  Background:
    Given the application is running

  Scenario: Inviting a teammate
    * the narrator says "Teammates are invited from the Users page."
    When I open "Users" from the menu
    * the narrator points at "role=button >> text=Invite" and says "Invite opens a form that asks for an email address."
    When I click the "Invite" button
```

- `* the narrator says "…"` speaks a line and shows it as a caption.
- `* the narrator points at "<selector>" and says "…"` also puts a spotlight on the element.
  The selector is any Playwright selector string (`text=…`, `role=button >> text=…`,
  `[aria-label=…]`, CSS). It must not contain a double quote.

In `dude test --e2e` the narration steps only check that their target exists, so the tutorial
also works as a regression test. `dude tutorials` records it (the recorder is
`e2e/support/tutorial.ts`) and writes `docs/docs/tutorials/<id>.mp4` + `.vtt` and the docs page.
Videos are built on each machine and never committed.

Read `e2e/features/project_tour.feature` and, with Postgres, `users_end_to_end.feature` before writing a new one: they are the
worked examples (the second creates its own test data and follows a page down to the database).

---

## Step 0 — Locate the project

```bash
find . -maxdepth 3 -name "dude.json" | head -1
```

Set `PROJECT_ROOT` to the directory containing `dude.json`. If there is none, stop with
_"No dude.json found — are you inside a dude project?"_.

---

## Step 1 — Pick the flow

Ask only for what the user hasn't given:

1. **Which flow?** One happy path a user really performs (sign in, create an item, invite
   someone). If they ask for "tutorials for the app", list the routes in
   `frontend/src/App.tsx` and the menu in `frontend/src/$components/Layout/constants.tsx`,
   propose 3–5 flows and let them choose.
2. **Who is watching?** End users (what to click and why) or developers (how the code fits
   together). That decides the wording, not the steps.

One scenario = one video. Keep each to **6–12 narration lines** (about 1–2 minutes).

---

## Step 2 — Read the code behind the flow (no guessing)

For every screen the flow touches, read:

- the page under `frontend/src/pages/` and the components it uses: the **exact** labels of
  buttons, fields, menu items, headings, empty states and success messages;
- the API calls it makes (`frontend/src/openapi/`) and the backend behind each one — the router
  in `backend/app/routers/`, its schemas, queries and models: validation rules, required fields,
  permissions, what is saved;
- existing page objects in `e2e/pages/` and step definitions in `e2e/steps/`: **reuse them**
  before writing new ones.

Every sentence of narration must be backed by code you read. Above each narration line that
makes a claim, put a Gherkin comment with the source:

```gherkin
    # frontend/src/pages/users/index.tsx :: UsersPage — rows link to /users/:id
    * the narrator points at ".ant-table" and says "Click any row to open that user's details."
```

When you can't confirm something in the code, leave it out of the narration.

---

## Step 3 — Write the scenario

1. Create `e2e/features/<snake_case>.feature`, tagged `@tutorial`, using the `Background` step
   `Given the application is running`.
   The scenario's name is the video's id (`Inviting a teammate` → `inviting-a-teammate.mp4`):
   it must differ from every other `@tutorial` scenario's, or `dude tutorials` stops. Reuse an
   existing name only to replace that tutorial, and then delete the old scenario.
2. Create `e2e/steps/<snake_case>.steps.ts` for the real steps (rules E2E002/E2E003). Put
   interactions in a page object `e2e/pages/<Name>Page.ts` when there are more than a couple
   (E2E004/E2E005). Never hard-code URLs in step files; use `this.baseUrl` (E2E007).
3. Narration style:
   - One idea per line, 10–25 words, present tense, second person ("Click **Save** to…").
   - Quote on-screen labels exactly as the code renders them.
   - Point at the element **before** the step that acts on it, so the viewer sees it first.
   - Open with what the flow achieves; close with the result and what to try next.
   - No double quotes inside a line (use single quotes), and no claims about speed,
     security or anything else you didn't read in the code.
4. Test data: if the flow needs a record or a signed-in user, create it in a step (through the
   UI or the API) rather than relying on whatever is in the database.

---

## Step 4 — Verify it as a test

```bash
cd "$PROJECT_ROOT"
dude lint --format json     # E2E rules for the new feature/steps/page files
dude up                     # the app must be running
dude test --e2e             # the tutorial must pass as a plain scenario first
```

On a lint error, `dude explain <CODE>` says how to satisfy the rule. Fix and re-run until both
pass. A failing scenario only produces a broken video.

---

## Step 5 — Build the video

```bash
cd "$PROJECT_ROOT"
dude tutorials "<Scenario name>"     # only this tutorial; --no-voice for captions only
```

- Needs `ffmpeg` on PATH. If it is missing, tell the user how to install it and stop.
- Voice-over needs `ELEVENLABS_API_KEY` in `.env` (`ELEVENLABS_VOICE_ID` and
  `ELEVENLABS_MODEL` are optional). Without it, or with `--no-voice`, the video is caption-only.
  A `@voice:<voice id>` tag on the scenario gives this tutorial a voice of its own; add it only
  when the user asks for one.
  Clips are cached in `.dude/cache/tutorials/`, so re-runs only pay for lines that changed.
- Watch `docs/docs/tutorials/<id>.mp4`. If a spotlight misses its element or a line is cut
  short, fix the selector or the wording and rebuild.

---

## Step 6 — Report

```
Tutorial created
═════════════════════════════════════════
Scenario    e2e/features/<name>.feature  (@tutorial, <N> narration lines)
Steps       e2e/steps/<name>.steps.ts   Page objects: <…|reused>
Video       docs/docs/tutorials/<id>.mp4 + .vtt  (voice: ElevenLabs | caption-only)
Docs        docs/docs/tutorials/index.md
─────────────────────────────────────────
dude lint: ✓   dude test --e2e: ✓
```

The docs site (`dude docs`) shows the video under **Tutorials**.
