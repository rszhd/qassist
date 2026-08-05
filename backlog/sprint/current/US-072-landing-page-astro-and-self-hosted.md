# US-072 — The landing page, onto the box and off React

**As a** visitor, **I want** `qassist.run` to arrive without downloading a
rendering framework it does not use — and, as the maintainer, so that the apex
stops being the one hostname deployed somewhere else, by someone else's build.

- **Status:** 🔨 **Built and measured** 2026-08-05, 8/13 — tier 1 is done and
  every claim in it is a measurement. The five left are the DNS cutover and one
  stand-up on the box, which are the maintainer's. **The site moved into this
  repo rather than staying in `qassist-landing`** — see
  [The repo split, reversed](#the-repo-split-reversed). See [Results](#results).
- **Priority:** P2 (current sprint)
- **Estimate:** ~2 h for the rewrite, plus one stand-up on the box
- **Depends on:** [US-007](done/US-007-https-reverse-proxy.md) (Traefik,
  hostname routing and ACME) and
  [US-070](US-070-user-manual-site.md) (the builder-loop stack this copies
  wholesale)

## The problem: two problems, and only one of them is real

The landing page is a Next.js app in a second repo (`qassist-landing`), hosted
on Vercel. It is one page. The stated worry was that Next.js is heavy to
self-host, and the plan was to move it onto the box beside the other five
stacks.

**The hosting worry does not survive measurement.** The site is already fully
static — no API routes, no middleware, no data fetching, no `next/image`. Adding
`output: "export"` to `next.config.ts` is a one-line change that produces plain
files, and nginx serves them. Measured, same page, same container, 1 CPU and
512 MB, 500 requests each:

| | Idle | After 500 requests |
|---|---|---|
| `next start` (Node server) | 114 MB | 125 MB |
| nginx + static export | 13 MB | 15 MB |

Note what the second row means: **there is nothing to be heavy.** Next.js is a
build tool here, not a server. And even under `next start` the page never
rendered per request — the build reports it as `○ (Static)`, prerendered once.
Those 114 MB buy a Node process that serves a file already on disk.

**The real problem is what the visitor downloads.** Measured from the export's
`index.html`, nine chunks, gzipped:

| | Client JS (gzipped) |
|---|---|
| Today | **197 KB** (658 KB raw) |
| Astro | **5.9 KB** (14.4 KB raw) |

The 5.9 KB figure is not an estimate from a benchmark. It is `lib/effects/*.ts`
plus `lib/cases.ts` bundled with esbuild and minified — the site's own code,
which is all that would remain.

## Why the React in this repo is doing nothing

Every one of the six `"use client"` components has the same shape:

```tsx
const ref = useRef<HTMLCanvasElement>(null);
useEffect(() => (ref.current ? initTraces(ref.current) : undefined), []);
```

No state, no props driving a re-render, no reactivity anywhere. React holds a
DOM node and calls one `init()` on mount. The effect modules take a plain
`HTMLElement` and never import React.

So the page ships a 197 KB rendering framework to make five `init()` calls.
Astro's `<script>` does that natively, and the effect modules, `globals.css`
(1,581 lines) and the subset `.woff2` files all move across untouched.

## What is explicitly *not* a reason to do this

Recorded so the next person does not re-argue it:

- **Not server resources.** Both approaches emit static files that nginx serves
  for 13 MB. The framework is absent at runtime either way.
- **Not SEO.** Next already prerenders 2,934 characters of visible text into
  `index.html` before any JavaScript runs. Astro prerenders the same text. This
  is a wash, and it was the original reason for looking.
- **Not first paint.** Next's chunks are deferred and do not block rendering.
  The gain is main-thread work *after* paint — interaction readiness on cheap
  phones, and Lighthouse TBT.

The single justification is 191 KB of gzipped JavaScript that does nothing the
page needs. That is enough, but it is the only one.

## Approach: two tiers that do not depend on each other

**Tier 1 — Astro.** Six `.tsx` components become `.astro` files whose
`<script>` imports the matching effect module. `next/font/local` becomes five
`@font-face` rules against the files already in `public/fonts/` — they are
pre-subset, so nothing is lost. The one `next/link` becomes `<a href="#top">`.
`vercel.json` goes. The `@/` path alias carries over through `tsconfig.json`.

**Tier 2 — a seventh stack on the box.** Copy `docker-compose.docs.yml`: stock
nginx serving a `dist` volume read-only, plus a long-lived builder holding the
clone and `node_modules` in a `src` volume, polling for a push. The styled 404
uses the same three Traefik `errors` labels added for the docs site in
`63818b3`, and `docker-compose.proxy.yml` stays untouched, as its contract
states.

**The tiers are independent, and the order does not matter.** Tier 2 works
today against `output: "export"`; tier 1 changes only what the builder runs.
Splitting them is what keeps a framework rewrite from being coupled to a DNS
change.

Builder-side cost, measured under 1 CPU / 512 MB:

| | `node_modules` | Cold install | Build |
|---|---|---|---|
| Next (static export) | 506 MB | 21 s | 20 s |
| Astro | 154 MB | — | ~5 s |

Both fit the cap with room. `npm ci` must **not** use `--omit=dev`: today's
`useTypeScriptCli` shells out to `tsc`, which is a devDependency. *(Moot as
built: Astro carries its own esbuild for type stripping and needs `typescript`
only for `astro check`, so `landing/publish.sh` runs a plain `npm ci` — the same
line `manual/publish.sh` runs, which is worth more than the saving.)*

## The repo split, reversed

**Planned:** the rewrite stays in `qassist-landing` and only the compose file,
the env example and the runbook land here, because `DEPLOY.md` states that
nothing about the deployment may live only on the box.

**Built:** the whole site landed here as `landing/`, on the maintainer's call
during implementation. It is the shape `manual/` already has — a static site in
a subdirectory, a `publish.sh` beside it re-read from the clone every poll, and
a builder that follows `dev`. What the split had been buying was a second repo
to keep in step and the one hostname built by someone else's CI, which is half
of what this story exists to end.

`docs/repo-model.md` had said the private repo's job was "billing, plans and the
marketing site". That line is corrected, and the reasoning is recorded there
rather than here: the page describes an AGPL product, links to the manual and
the source, and a fork serving its own copy is a supported thing to do — so by
the routing rule's own "yes, or ambiguous → this repo", it was never the private
side's. Billing UI is, and none of it is on this page.

The consequence for tier 2 is one line: `LANDING_REPO` points at this repo and
`LANDING_BRANCH` at `dev`, so the trigger is a push touching `landing/**` rather
than a push to a second repo's default branch.

**`qassist-landing` is untouched and still live.** It sits at `05bb0d1` on
`main` and Vercel keeps serving the apex from it until the `A` record moves —
which is what makes the cutover reversible right up to the DNS change. Archive
it *after* the stand-up is verified, not before.

Three places assert the apex is hosted elsewhere and become wrong on tier 2:
`DEPLOY.md` (the "subdomain, not the apex" paragraph and the stack table),
[`docs/deploy/production.md`](../../../docs/deploy/production.md) line 12, and
[US-007](done/US-007-https-reverse-proxy.md) line 21. US-007 is closed, so its
line is history and stays; the two live docs get corrected.

**Do not touch the MX, SPF or DKIM records.** Only the apex `A` record moves.
`DEPLOY.md` already notes that the mail records belong to the domain rather than
to any stack, and Resend's sender domain rides on them.

## This closes US-070's last marketing criterion

[US-070](US-070-user-manual-site.md) was 9/11, and one of the two open criteria
was "the marketing site links to the manual — marketing is a second repo".
`lib/links.ts` read:

```ts
export const DOCS = "https://github.com/rszhd/qassist/blob/main/docs/quickstart.md";
```

That points at a contributor file on GitHub, not at `docs.qassist.run`. Fixing
it is one line, and it is part of this story rather than a stray commit in
another repo.

## Acceptance criteria

- [x] `qassist.run` is built from Astro and ships **under 10 KB of gzipped
      JavaScript**, measured over every script the built `index.html`
      references — against 197 KB today. **6,849 bytes gzipped / 14,439 raw**
- [x] The page looks and behaves the same: the hero demo, the traces canvas, the
      terminal, the monitor strip and the section reveals all still run —
      all five probed in a browser, not eyeballed
- [x] `globals.css` and the subset `.woff2` files carry over unmodified, and no
      font is synthesised — nothing above weight 600 is requested. **One
      exception, and it is not a restyling:** four lines of `globals.css` changed
      because the `--font-geist` indirection existed only to hold the family name
      `next/font` hashed per build
- [x] The prerendered HTML still carries the full copy with JavaScript disabled
      (~2,900 characters of visible text), so the SEO position is not traded
      away. **2,883 characters**
- [ ] `qassist.run` serves from the box over HTTPS on its own Let's Encrypt
      certificate, and `www` resolves the same way — **needs the stand-up**
- [ ] A push to `dev` touching `landing/**` is live within one poll interval,
      with no workflow run, no image build and no registry round trip —
      **needs the stand-up**
- [x] The whole stack is `docker-compose.landing.yml` plus `.env.landing`: no
      cron, no host script, no `nginx.conf`, and `docker-compose.proxy.yml` is
      unchanged
- [ ] A mistyped URL gets the site's own 404, not nginx's, via the Traefik
      `errors` middleware — not by mounting a config file. **The page and the
      three labels are built; the behaviour proves on the box**
- [ ] Standing it up touches no other stack: `~/qassist` is only checked out,
      the builder's clone is a volume of its own, and production, staging, demo,
      preview and docs see nothing — **needs the stand-up**
- [ ] The apex `A` record moves and the MX, SPF and DKIM records do not; a
      magic-link email still arrives after the cutover — **the maintainer's**
- [x] `DEPLOY.md` carries the landing stack in its table and its "subdomain, not
      the apex" paragraph is corrected, `docs/deploy/production.md` line 12 with
      it, and a `docs/deploy/landing-site.md` runbook says how to publish by hand
- [x] `lib/links.ts` points `DOCS` at `docs.qassist.run`, closing
      [US-070](US-070-user-manual-site.md)'s marketing-link criterion
- [x] `node scripts/check-doc-links.mjs` passes over the new and edited docs

## Out of scope

- **A blog.** Astro is the right host for one and content collections are the
  reason, but nothing here adds `/blog`.
- **Touching `frontend/`.** The app stays a React SPA at `app.qassist.run`.
  Astro's weakness is shared client state across islands, and that is exactly
  what the app has — this story does not go near it.
- ~~**Merging the two repos.** The landing site stays separate, per
  [`docs/repo-model.md`](../../../docs/repo-model.md); only its hosting
  moves.~~ **Reversed during implementation** — the site is `landing/` in this
  repo, and `docs/repo-model.md` is corrected. See
  [The repo split, reversed](#the-repo-split-reversed).

## Results

**Tier 1 is done and every number here was measured, not estimated.**

### What the visitor downloads

Over every `<script>` the built `index.html` references — five inline modules
and one file — gzipped at level 9:

| | Raw | Gzipped |
|---|---|---|
| Next.js, nine chunks | 658 KB | **197 KB** |
| Astro, six scripts | 14,439 B | **6,849 B** |

The raw figure landed on the story's estimate exactly (14.4 KB). The gzipped one
came in at 6.8 KB against a predicted 5.9 KB, and the gap is the measurement
rather than the code: the estimate gzipped one esbuild bundle, and this gzips six
blobs that cannot share a dictionary. Five of the six are inline in `index.html`
and are really compressed *with* the HTML, so 6,849 B is the pessimistic reading
and the true transfer is lower. Either way it is a **96.5% cut** and well inside
the 10 KB the criterion asks for.

The stylesheet is 23,397 B raw / 5,651 B gzipped, unchanged in substance.

### That the page still works, measured rather than looked at

A headless Chromium against the built site — `qassist:latest` already carries
Playwright, so this needs nothing installed:

- **`traces.ts`** — both surfaces sized (1440×1265 and 1440×482, the second
  being the `band: 0.46` hero) and both painted: 5,340 and 3,008 non-transparent
  pixels sampled off the canvas, so the field is drawn and not merely present.
- **`demo.ts`** — `.demo[data-phase]` leaves `idle`, runs, and returns; the feed
  fills with seven rows.
- **`terminal.ts`** — `.term.armed` appears, which is what `check.py` already
  waits on.
- **`monitor.ts`** — `.mon-tip` is empty in the served HTML and, on hovering the
  failed tick, reads "✕ failed / latest run / Discount code applies / Expected
  −30.00 for 25% — the code took 20% / report emailed to 3 recipients".
- **`reveal.ts`** — 10 elements armed with `data-rv`, all `on` after the walk.

`scripts/check.py` at 1440 / 1024 / 390: no horizontal overflow at any width,
`h1` resolving to `Geist` and `.stage-url` to `Geist Mono` (so the faces load
rather than falling back), nav 60 px, and the grid collapsing to one column at
390. All five faces report `loaded`, at 400/500/600 only — and `globals.css`
asks for no weight but 500 and 600, headings included, so nothing can be
synthesised.

### The one thing that did not carry over unmodified

`globals.css` lost four lines. `--mono` and `--sans` had pointed at
`var(--font-geist-mono)` and `var(--font-geist)`, which existed because
`next/font/local` hashes the family name per build and the real name was not
knowable at authoring time. With the faces declared by hand in
`src/styles/fonts.css` the variables would have held the literal strings
`"Geist Mono"` and `Geist`, which is an indirection with nothing left to
indirect. The families are named directly now. Every rule below is untouched,
and the five `.woff2` files are byte-identical.

### What Astro made awkward, and where it shows

One thing, and it is worth knowing before the next component: **an Astro
`<script>` is hoisted and bundled once per page, not run per component
instance.** `Surface.astro` renders twice with different `seed`/`flip`/`band`,
and the script cannot see either instance's props. So the options ride on the
element as `data-` attributes and the script loops over `canvas.surface`. Any
future component that is used more than once with different props hits this;
the shape above is the answer.

Two components stopped existing. `SectionReveal` rendered `null` and existed
only because running one function on load needed something to mount — it is now
a `<script>` in `index.astro`. `Bar` prepended a class name and is now the class
name. Two others lost their arrays: `Capabilities` and `CallToAction` held
markup in `const` data, which Astro frontmatter cannot do, so their six and
three items are written out — which also puts them in reading order on the page
and nowhere else.

### Tier 2 is written and validated, not stood up

`docker compose config` resolves, both hostnames land on one router, and
`docker-compose.proxy.yml` is untouched. The `www` handling is the one thing the
docs stack has no equivalent of: `www.qassist.run` is on the same rule and the
same certificate, and a `redirectregex` middleware 301s it to the apex with the
path intact — first in the chain, so nothing else spends work on a request for
the wrong hostname. Without it `www` would be a second indexable copy of the
page rather than a name people type.

The remaining five criteria all reduce to one stand-up and one DNS change, and
[`docs/deploy/landing-site.md`](../../../docs/deploy/landing-site.md) is the
runbook for both. **The mail records are the thing to be careful with:** `MX`,
`SPF` and `DKIM` are on the apex and only the `A` record moves.
