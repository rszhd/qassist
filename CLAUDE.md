# CLAUDE.md

QAssist (formerly QAgent) — goal-based AI browser testing. User gives a URL +
plain-English goal; a Python agent drives real Chromium via browser-use,
streams the session live over WebSocket, judges pass/fail, renders a PDF
report. Self-hosted via Docker. Hosted paid tier planned at qassist.run.

## Architecture (full details: README.md)

React viewer (`frontend/`) → Express REST + WS relay (`server/src/server.js`)
→ spawns `agent/run_agent.py` per run (NDJSON on stdout: `frame`/`step`/`done`
events, relayed to WS) → on completion `agent/make_report.py` renders the PDF.
Artifacts land in `runs/<runId>/`. `docker compose up` builds one app image
plus a `db` (Postgres) service.

Per-directory conventions live in `server/CLAUDE.md` and `frontend/CLAUDE.md`.

Saved tests group into a **project**, and within it at most one **module**; a
**suite** is the many-to-many alternative, scoped to one project. All three are
runnable in one call; path params take a slug or a uuid. **Grouping is revealed
progressively**: with no projects the Run view is exactly the pre-US-023 UI —
keep it that way when adding features.

## Design principles

- **Worker is stateless.** Durable state (tests, runs metadata, schedules) lives
  in the Postgres control plane (`db/`); the live WS relay stays in memory.
  Artifacts stay on disk under `runs/<id>/` — the DB stores metadata and
  verdicts, never blobs.
- **Self-host is always free.** Billing is env-gated: `STRIPE_*` unset = no
  billing UI, no gating. LLM tokens are BYOK on every tier. Placement rules:
  `docs/repo-model.md`.
- **No auth configured = current single-token behavior** (`WORKER_API_TOKEN`).

## Stack decisions (settled — don't relitigate)

- **Express, not NestJS.** Plain JS with `// @ts-check` + JSDoc types; no TS
  build step. Split by feature when files grow, target ≤~300 lines per file.
- **Raw SQL via `pg`, no ORM.** Schema source of truth is `db/migrations/*.sql`
  (numbered, applied in order). Always parameterized. Rationale + ER diagram:
  `db/README.md`.
- **Auth: magic-link email via Resend, no passwords** (US-021). Signed one-time
  link → HTTP-only session cookie; signup == login.
- Frontend: React 18 + Vite (JSX). Agent: Python + browser-use + Playwright.
- **Code explains itself; comments are the exception.** Spend the effort on
  names and structure. Write a comment only for a non-obvious *why* (workaround,
  ordering constraint, protocol quirk) or a bare number that can't hold a named
  token (CSS breakpoints). JSDoc annotations aren't comments — `npm run check`
  reads them, keep them.
- Avoid: microservices, GraphQL, message queues, codegen/DSLs, barrel files,
  abstraction layers "for later".

## Roadmap & docs

- `backlog/` — one file per user story by sprint folder; `sprint/current/` is
  current scope, `sprint/current/done/` the shipped ones, so the folder itself
  is the remaining work. Read the relevant US-xxx before implementing it; when
  finished, `git mv` it into `done/` and update `backlog/README.md` in the same
  commit. **Results go in the story file**; its README row is a verdict and a
  date, and a lesson that outlives the story goes to the doc owning the subject.
  The move re-bases links **both ways** — the ones inside the moved file and the
  ones pointing at it — so run `node scripts/check-doc-links.mjs` after it. CI
  runs it too, but on a PR into `dev`, which is late.
  **`backlog/README.md` gets the same treatment as the register** — re-read the
  whole file before appending to it, and check the tables still render. It was
  cut 7,400 → 3,285 words on 2026-07-27 and was back to 6,063 the next day,
  because each append restated results and move-rationale the story file already
  held, and one had merged two rows of a table into one line unnoticed. It is the
  index: rows are verdict + date, and *why a story moved sprint* is that story's
  Status, not a running commentary here.
- `manual/` — **the user manual**, a VitePress site published to
  `docs.qassist.run` off `dev` (US-070). `docs/` is contributor material and
  `manual/` is user material, and the split is the point: a page useful to both
  is written for the user in `manual/` and **linked** from `docs/`, never copied.
  It publishes without a promotion — a push to `dev` touching `manual/**` is
  live within one poll, so prose is not behind a gate that exists for code.
  Stack and runbook: `docs/deploy/docs-site.md`. Check a change with
  `cd manual && npm run build`, which fails on a dead internal link;
  `scripts/check-doc-links.mjs` is a different check and both run.
- `landing/` — **the landing page** at `qassist.run`, an Astro site published
  off `dev` by the same builder-loop shape as `manual/` (US-072). It moved here
  from a second repo on Vercel; `docs/repo-model.md` says why. It ships **6.8 KB
  of gzipped JS** where the Next.js version shipped 197 KB, so the rule is: if a
  change to this directory needs a UI framework, it does not belong on the page.
  Its `src/styles/globals.css` is the page's own design system and is **not**
  `docs/design-system.md`, which governs the app. Check a change with
  `cd landing && npm run build`; deployment is `docs/deploy/landing-site.md`.
- `docs/api.md` — the HTTP surface. A new endpoint is documented **here**, not
  in `README.md`; the README keeps only the four calls that get a first run out
  of the box and links here for the rest. What a *user* does with those
  endpoints (the CI trigger, variables, sessions) is `manual/`.
- `docs/auth-in-tested-flows.md` — reaching what is behind the *tested app's*
  login: saved sessions, email codes, social login, and what is out of reach.
  Not US-021, which is QAssist's own login.
- `db/README.md` — control-plane schema ground rules.
- `docs/design-system.md` — UI vocabulary, type/spacing/size tokens, palette.
- `docs/repo-model.md` — open-source vs paid-cloud boundary.
- `docs/testing.md` — testing philosophy, and the pg-mem/mutmut details below.

## Run / develop

- Full stack: `cp .env.example .env` then `docker compose up --build` → :8080.
- Dev servers: `cd server && npm run dev` (:8081) and `cd frontend && npm run
  dev` (Vite proxies /api, /ws). Setup details: README "Local development".
- **One dev server per port.** `predev` aborts if :8081 is taken; `node --watch`
  survives `EADDRINUSE`, so a duplicate becomes a stale-serving watcher racing to
  bind. If a change isn't live, hunt duplicate watchers and kill by PID (npm
  parents first) before re-reading code.
- **Verify server:** `cd server && npm test` (node --test + supertest,
  in-process, stubbed agent/report) and `npm run check` (tsc over JSDoc). Both
  after editing `server/src/`; add a test per new endpoint.
- **pg-mem is not Postgres** — it passes broken SQL (partial indexes return
  wrong rows, array params don't bind, timestamps lose precision). SQL whose
  correctness needs real DB semantics gets a real server;
  `scheduler-postgres.test.js` is the pattern. Full details: `docs/testing.md`.
- **Verify agent:** `cd agent && .venv/bin/python -m pytest` (pure stdlib units,
  no browser/IMAP/network). Add a case per pure helper touched. Mutation audit
  (`mutmut`) and rationale: `docs/testing.md`.
  **With no `.venv`, run it in a throwaway container instead** — never conclude
  the suite can't run:

      docker run --rm --entrypoint sh -v "$PWD/agent:/src:ro" -w /src qassist:latest \
        -c '/opt/venv/bin/pip install -q "pytest>=9,<10"; /opt/venv/bin/python -m pytest -q'

  Mount the worktree and install pytest, both for the same reason: the image
  installs `requirements.txt` only (dev deps are deliberately out) and `COPY`s
  `agent/` at build time, so the *running* container's copy is as old as the last
  build. That image also has `browser_use`, which makes
  `python -c "import run_agent"` a real import check where the host can only
  byte-compile.
- **Verify frontend:** `cd frontend && npm test` (Vitest) and `npm run build`.
  `curl` a new endpoint against :8081 before wiring it into a view. For visual
  changes, **ask before screenshotting — often quicker for me to look myself.**
- Report iteration: render against `sample-report.pdf` locally; don't burn real
  runs to tweak the report. What produced it is
  `agent/tests/fixtures/sample_report_data.json` — `python make_report.py
  <that> sample-report.pdf`. It is the cover alone (`steps: []`) on purpose: with
  no screenshot files on disk every step draws a grey `SCREENSHOT` placeholder,
  which makes the sample look broken rather than empty. For the multi-page
  shape, render `broken_page_report_data.json` beside it.

## Workflow rules

- **Never auto-deploy.** Always ask before deploying to the server.
- **A red test is fixed in the code, not the assertion.** A failure caught a
  real regression — change the implementation until it passes. Editing the
  expected value is legitimate only when the behaviour was *meant* to change, and
  the commit says which and why. Never loosen, delete, or skip an assertion to
  reach green.
- **Assertion-first for correctness-critical, easy-to-get-subtly-wrong pieces**
  (scheduler claim, slot math, redaction, billing gates): the maintainer
  writes/reviews the assertion *first*, then the implementation is written
  against it. Spotting this class is **Claude's job** — surface the candidate and
  wait for the reviewed assertion; don't assume a piece is ordinary. CRUD/wiring
  stay test-alongside. Known surfaces: `backlog/correctness-critical.md` (add a
  row when new work joins); reasoning: `docs/testing.md`.
- **A row in `correctness-critical.md` is an index line, not the account.** One
  or two sentences on the *shape* of the failure, links to the story, names the
  test files — the spellings, enumerations and dependency-source traps go in the
  US-xxx file, and any lesson outliving it in `docs/testing.md`. The register is
  read before starting work, so it has to fit on a screen. It did not: 29
  append-only commits took it to 5,479 words. **Re-read the whole file before
  appending to it, and check the result still renders** — every one of those
  edits was locally correct and none could see the file it was in, so a blank
  line one of them left behind ended the table and the eight rows appended after
  it stopped being rows at all.
- Don't commit or push unless asked. `dev` is the working branch; PRs → `dev`.
  Promotion is **dev → staging → main** (US-052): a push to `staging` builds
  `ghcr.io/<owner>/qassist:staging` and that is what `staging.qassist.run` runs,
  so proving a change on a real box costs a merge, not a version tag. `main`
  only receives what staging survived, and releases are tagged from `main`.
  Never push to `main` directly. Runbook: `DEPLOY.md` indexes one file per
  stack; the chain itself is `docs/deploy/staging.md`.
- **`preview` is a spur off that chain, not a stage in it** (US-055).
  `git push -f origin HEAD:preview` from *any* branch, merged or not, and
  `preview.qassist.run` rebuilds on the box in seconds — no CI, no registry. Use
  it for a live look; nothing ever merges *out* of it, which is what keeps
  `main`'s `--ff-only` fast-forward from staging true. It runs **real mail and
  Stripe in test mode** (revised 2026-07-26 — US-055 shipped without them and
  that put every billing change on the slow loop for no saving). What it still
  is not: seeded, CI-built, or promotable. A change that needs a *populated*
  database is what genuinely still goes to staging. Rationale and the webhook
  caveat: `docs/deploy/preview.md` → "What preview must not become".
- **CI does not run on a push to `dev`** (US-055) — only on a PR into `dev`, a
  push to `staging` or `main`, and inside the release workflow. So `npm test`
  locally after touching `server/src/` is load-bearing, not a courtesy: the next
  thing that catches a red test is the merge to `staging`.
- Never log or commit secrets; `.env` stays untracked. Bearer token required on
  every API/WS call.
