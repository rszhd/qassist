# landing/

The landing page at **qassist.run**. Astro, no UI framework, served from the box
as static files.

```bash
npm install
npm run dev          # http://localhost:4321
npm run build        # what the builder runs — output in dist/
npm run preview      # serve dist/ to look at what ships
```

It is deployed by [`docs/deploy/landing-site.md`](../docs/deploy/landing-site.md)
— a push to `dev` touching `landing/**` is live within one poll, with no CI run
and no image build, exactly as `manual/` is.

## Layout

```
astro.config.mjs     `format: "file"`, so nginx needs no try_files rule
src/
  pages/
    index.astro      the landing page — sections in reading order
    404.astro        served by Traefik's errors middleware, keeps the 404 status
  layouts/Base.astro the html shell: title, description, dark colour-scheme
  components/        one per section, plus Nav / Footer / Mark
  styles/
    globals.css      the whole design system (see below)
    fonts.css        the five @font-face rules
  lib/
    cases.ts         the three scripted runs the hero performs — one goal,
                     one workflow, one attached document
    effects/         the animations, as plain DOM modules
public/fonts/        the subset woff2 faces
scripts/check.py     responsive / overflow check (see below)
publish.sh           one publish attempt; the builder's loop body
```

## No framework, and that is the feature

The page ships **6.8 KB of gzipped JavaScript**, and all of it is `src/lib/`. It
shipped 197 KB before US-072, when this was a Next.js app in a second repo: six
`"use client"` components, none of which had state, props driving a re-render,
or any reactivity — each one held a DOM node and called one `init()` on mount.
That is a rendering framework downloaded to make five function calls, and
Astro's `<script>` does it natively.

So the rule for anything added here: **if it needs a framework, it does not
belong on this page.** Astro's weakness is shared client state across islands,
which is exactly what the app has — the app stays a React SPA at
`app.qassist.run`, and nothing about this directory is a precedent for it.

An Astro `<script>` is hoisted and bundled once for the page, not run per
component instance. `Surface.astro` is the one place that bites: two surfaces
with different options, so the options ride on the element as `data-`
attributes and the script loops over `canvas.surface`.

## The stylesheet

`src/styles/globals.css` is hand-written and is the design system — tokens at
the top (colour, spacing, type scale, radii), then one section of rules per
region of the page. There is no CSS framework. Adding a page means reusing the
tokens and the existing primitives (`.wrap`, `.section`, `.kicker`, `.lede`,
`.btn`, `.card`, `.grid`/`.cell`), not writing a second visual language next to
this one.

It is dark only. The tokens are literal values rather than a `light-dark()`
pair, so there is no second ground to keep in step.

**It is not `docs/design-system.md`.** That one governs the app. The two are
separate on purpose and neither imports the other.

`src/styles/fonts.css` is Geist and Geist Mono, subset, at 400/500/600 —
nothing above 600, so no rule can make a browser synthesise a fake bold.

## The animations

Four things move: the hero demo, the quickstart terminal, the monitoring history
strips and the section reveals. They are scripted choreography — a typing
cadence, a pointer path, a few dozen class flips on a timeline — so they are
written as imperative modules under `src/lib/effects/`, each one taking an
element and returning a teardown:

```astro
<script>
  import { initDemo } from "@/lib/effects/demo";

  const hero = document.querySelector<HTMLElement>("header.hero");
  if (hero) initDemo(hero);
</script>
```

The markup owns the page; the effect owns the timeline. The one exception is the
hero composer's brief, where which lines exist is itself part of the timeline —
a goal is one sentence, a workflow is four numbered steps arriving in order, a
document is attached and its criteria come up underneath — so `demo.ts` builds
those lines.

Every module returns to a finished, readable state under
`prefers-reduced-motion: reduce` rather than animating.

## Checking it

`scripts/check.py` loads the built site at 1440 / 1024 / 390, walks it top to
bottom so every observer fires, asserts nothing overflows horizontally, prints
the computed type and grid values and writes `shot-<width>.png` next to itself.

It drives a real browser, so it needs a server running and Playwright installed:

```bash
pip install playwright && playwright install chromium
npm run build && npm run preview &
CHECK_URL=http://localhost:4321 npm run check
```

With no Playwright on the host, `qassist:latest` already carries it:

```bash
npm run build
docker run --rm -v "$PWD:/site" -w /site --entrypoint sh qassist:latest -c '
  /opt/venv/bin/python -m http.server 8099 --directory /site/dist &
  sleep 1
  CHECK_URL=http://localhost:8099 /opt/venv/bin/python scripts/check.py'
```

## Adding a blog

`src/pages/` is a directory, not a single page, and the shell assumes nothing
about there being one route. A blog is `src/content/` plus a `[slug].astro` —
content collections are most of why Astro was the choice. Nothing here adds it.

The nav links are in-page anchors today and would need to become real hrefs
first.
