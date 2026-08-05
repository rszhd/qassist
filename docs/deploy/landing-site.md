# The landing site — `qassist.run`

The front page, built from `landing/` on `dev` and served as static files.
Orientation and the other stacks: [`DEPLOY.md`](../../DEPLOY.md).

It is the **apex**, and until 2026-08-05 it was the one hostname deployed
somewhere else by someone else's build — a Next.js app in a second repo on
Vercel. US-072 moved both halves: the site is Astro in `landing/` in this repo,
and it is served from the box by the stack below.

It is a **spur off the promotion chain**, exactly as
[the docs site](docs-site.md) is, and for the same reason: the promotion chain
is a gate on *code*, and a front page is prose. Putting a wording fix behind
`dev → staging → main` and an image rebuild is how the copy stops getting
fixed. A push to `dev` touching `landing/**` is live within one poll interval,
with **no workflow run, no image build and no registry round trip**.

## What it is

Two containers and two volumes, and that is the entire stack —
[`docker-compose.landing.yml`](../../docker-compose.landing.yml) plus a small
`.env.landing`. Nothing is configured on the host: no cron, no script in a home
directory, no `nginx.conf`, and `docker-compose.proxy.yml` is untouched.

| | |
|---|---|
| **`web`** | `nginx:alpine` serving the `dist` volume read-only, carrying the Traefik label block. **No config file is mounted** — that is bought by Astro's `build.format: "file"`, which emits `.html` paths the default server block serves with no `try_files` rule. |
| **`builder`** | `node:22-alpine`, long-lived, holding the clone and `node_modules` in the `src` volume and looping: fetch, build if `landing/` moved, rsync into `dist`. |

If that reads like [`docker-compose.docs.yml`](../../docker-compose.docs.yml),
it is meant to. The two sites are the same workload and the files are kept as
close as their differences allow, so a difference between them is a signal
rather than drift. There are two:

- **Two hostnames on one router.** `www.qassist.run` is on the same rule and the
  same certificate, and a `redirectregex` middleware 301s it to the apex with
  the path intact. `www` is not a second site; without the redirect it would be
  one, with its own indexable copy of every page.
- **`landing/publish.sh` builds Astro, not VitePress.** Same stamp, same
  lockfile check, same `rsync --delete`.

**Publishing is writing files into a volume.** No container is recreated, no
image is pulled, and `web` never restarts.

The loop body is [`landing/publish.sh`](../../landing/publish.sh) **in the
repo**, not in the compose `command`, and it is re-read from the clone every
iteration. So improving what a publish does is a commit to `dev` that takes
effect on the next poll — not a compose edit and not a `docker compose up -d`.

## What it costs

1. **A sixth stack, and as cheap as the fifth.** A static nginx idling at a few
   MB and a builder that is idle between pushes. No app, no Postgres, so
   `DEPLOY.md`'s RAM budget is untouched. Measured under 1 CPU / 512 MB, nginx
   over the export idles at 13 MB and holds 15 MB after 500 requests — against
   114 → 125 MB for the `next start` this replaced, which was serving a file
   already on disk.
2. **Two DNS records**, and a certificate Traefik issues and renews on its own.
3. **The builder publishes unattended.** It builds whatever is on `dev`, so a
   half-written change on `dev` is a public front page. That is a worse look
   than a half-written manual page, which makes this the stack most likely to
   want the escape hatch — and it is the same one: point `LANDING_BRANCH` at a
   `landing` ref and force-push to it exactly as preview does, no other change.
4. **Disk.** Small, and bounded rather than trusted: the clone is `--depth 1`,
   `npm ci` runs only when the lockfile moved, and its cache is dropped after
   each install. Astro's `node_modules` is 154 MB against Next's 506 MB.
   Production shares this disk.

## Standing it up

**1. DNS.** An `A` record for `qassist.run` → the same IP as the other
hostnames, and one for `www.qassist.run` beside it. **Move only the `A`
record.** The `MX`, `SPF` and `DKIM` records are on the apex too and they belong
to the domain rather than to any stack — Resend's sender domain rides on them,
so touching them breaks magic-link email for every environment at once.

**2. The compose file.** `~/qassist` is the shared checkout the other stacks
read their compose and env files from, and it is only ever **checked out** here
— never built in, never branch-switched. `checkout <ref> -- <paths>` writes
those paths and nothing else, so it cannot disturb a running stack:

```sh
cd ~/qassist
git fetch origin && git checkout main -- docker-compose.landing.yml .env.landing.example
```

**Take the ref that actually carries the files.** The box's checkout sits on
`staging`, and the docs stack hit this on its first stand-up: neither branch had
the files yet, because a site that publishes off `dev` never needed a promotion
to work. If `main` does not have them, `git checkout origin/dev -- …` and let
the later `checkout` reconcile it — the content is byte-identical, so there is
no conflict to resolve.

**3. Configure.**

```sh
cp .env.landing.example .env.landing
$EDITOR .env.landing        # the two hostnames are the only values with no default
```

There is nothing secret in it. The builder clones over public https and holds no
credential, which is most of why this stack can be trusted to run unattended.

**4. Up.**

```sh
docker compose -p qassist-landing -f docker-compose.landing.yml \
  --env-file .env.landing up -d
```

The first cycle is the slow one: a clone plus a cold `npm ci`, a minute or two.
Watch it land:

```sh
docker compose -p qassist-landing logs -f builder
# publishing landing <tree sha> from dev
# installing dependencies
# published 2 pages
```

## Verifying it

```sh
curl -sSI https://qassist.run | head -1                # 200
curl -sSI https://qassist.run | grep -i x-robots-tag   # all — this one IS indexed
curl -sS  https://qassist.run | grep -o '<title>.*</title>'
```

**`www` redirects rather than serving.** Both spellings must answer, and only
one of them may answer with a page:

```sh
curl -sSI https://www.qassist.run | head -2            # HTTP/2 301, location: https://qassist.run/
curl -sSI https://www.qassist.run/#how | grep -i location   # the path survives the redirect
```

**A mistyped URL gets the site's own 404.** Astro's `build.format: "file"` means
a path with no `.html` is a 404, and stock nginx would answer those with its own
page. Three `errors` labels on `web` — not an `nginx.conf`, which is the one
thing this stack exists without — make Traefik re-fetch the body from the same
service while keeping the status:

```sh
curl -sSI https://qassist.run/pricing | head -1        # HTTP/2 404
curl -sS  https://qassist.run/pricing | grep '<title>' # Page not found — QAssist
```

Both halves matter and it is easy to fix one and not the other: a styled page
returning **200** tells a crawler the URL is real, and a bare nginx page
returning 404 leaves a reader with no way back.

**The page is not shipping a framework.** The whole point of US-072, and the one
check that catches a regression nothing else would:

```sh
curl -sS https://qassist.run | grep -c '<script'       # 6, five of them inline
```

Locally, over every script the built `index.html` references:

```sh
cd landing && npm run build
# 14.4 KB raw / 6.8 KB gzipped — it was 197 KB gzipped under Next
```

Isolation, the same question asked of every stack:

```sh
docker volume ls | grep qassist-landing   # qassist-landing_src, qassist-landing_dist
docker compose -p qassist ps              # production untouched by a publish
```

## Publishing by hand

When the poll is not enough — you pushed thirty seconds ago and want it now, or
you want to see the build output:

```sh
docker compose -p qassist-landing exec builder sh /src/landing/publish.sh
```

It is the same script the loop runs and it is idempotent: with nothing new it
prints nothing and exits 0.

**To force a rebuild of an unchanged tree** — after changing something the stamp
cannot see, such as a dependency pinned by a range:

```sh
docker compose -p qassist-landing exec builder rm -f /src/.publish-stamp
docker compose -p qassist-landing exec builder sh /src/landing/publish.sh
```

**To start from nothing** — a corrupted clone, a wedged `node_modules`:

```sh
docker compose -p qassist-landing down -v   # both volumes; nothing here is state
docker compose -p qassist-landing -f docker-compose.landing.yml \
  --env-file .env.landing up -d
```

`down -v` is safe on **this** project and on no other one on the box. The
landing stack holds no data: the source is GitHub and the site is a build
product.

## When something is wrong

**The site is stale.** Read the builder log first — the loop prints a line per
publish and swallows a failure with `publish failed; retrying next poll` rather
than dying, so a broken build leaves the *previous* page up and says so once per
poll. That is deliberate: a red build must not take the front page down.

**Nothing publishes and the log is silent.** The stamp matched. Confirm what the
builder thinks it has:

```sh
docker compose -p qassist-landing exec builder cat /src/.publish-stamp
git rev-parse origin/dev:landing       # locally — the two should differ if you pushed
```

**`www` loops.** `LANDING_WWW_HOST` was set to something that still starts with
`www.` after the redirect, or to the same value as `LANDING_HOST` while that
value starts with `www.`. The regex strips exactly one leading `www.`.

**The build itself fails.** Reproduce it where the output is readable rather
than in a loop:

```sh
cd landing && npm ci && npm run build
```

**The page looks wrong at some width.** `landing/scripts/check.py` loads the
built site at 1440 / 1024 / 390, walks it top to bottom so every observer fires,
asserts nothing overflows horizontally and prints the computed type and grid
values. It needs a server and Playwright:

```sh
cd landing && npm run build
npx --yes serve dist &          # or any static server on :3000
CHECK_URL=http://localhost:3000 npm run check
```

## What the landing site must not become

- **Not a second app.** Static files only: no auth, no API, no database. The
  moment it needs a request handler it has stopped being a landing page — and
  the tell is `.env.landing` growing a value that also appears in `.env`. This
  is the stack under the most pressure to break that rule, because a pricing
  page that knows about plans is one small step from a checkout.
- **Not a second design system.** `landing/src/styles/globals.css` is the page's
  own and is dark-only; `docs/design-system.md` governs the app. They are
  separate on purpose and neither imports the other.
- **Not a gate.** Nothing merges out of it and nothing waits on it, for the same
  reason preview and the docs site are spurs.

## Deferred, not dead: a blog

Astro is the right host for one and content collections are the reason — a
`landing/src/content/` directory and a `[slug].astro` route, with no new stack
and no new hostname. Nothing here adds it. The nav's links are in-page anchors
today and would need to become real hrefs first.
