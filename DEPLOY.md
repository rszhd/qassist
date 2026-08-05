# Deploying QAssist

The runbook for the public deployment at **app.qassist.run** (US-007).
Everything here is in the repo — nothing about the deployment may live only on
the box, so a rebuilt server is this document plus `.env`.

The app is on a **subdomain, not the apex** (decided 2026-07-25): `qassist.run`
serves the landing page and `app.qassist.run` serves the app, and that split
still holds. What changed on 2026-08-05 is where the apex is served *from* —
US-072 moved it off Vercel and onto this box, so the hostnames that resolve here
are now `qassist.run` and `www.qassist.run` as well as `app.qassist.run`,
`staging.qassist.run`, `demo.qassist.run`, `preview.qassist.run` and
`docs.qassist.run`.

The apex being ours changes nothing about **the mail records**. `MX`, `SPF` and
`DKIM` sit on the apex because mail sends as `…@qassist.run`, they belong to the
domain rather than to any one stack, and moving the landing page moves only the
`A` record.

Self-hosting does **not** need any of this: `cp .env.example .env && docker
compose up` still serves the app on :8080 with no proxy and no certificate. This
is the overlay for putting it on a public hostname over HTTPS.

## The runbooks

One per stack. Each is standalone — stand-up, verification and the traps that
stack has actually hit — so a question about one costs reading one.

| Runbook | For |
|---|---|
| [Production](docs/deploy/production.md) | First-time setup, verifying a deployment, deploying a new version, capacity for a new subscriber, per-account concurrency. |
| [Staging](docs/deploy/staging.md) | Standing staging up, seeding it, verifying the isolation, and promoting `dev → staging → main`. |
| [Preview](docs/deploy/preview.md) | The force-push spur: what it costs, standing it up, and what it must never become. |
| [The demo sandbox](docs/deploy/demo.md) | `AUTH_MODE=demo`, per-visitor tenants, the reaper, and keeping mail silent. |
| [The docs site](docs/deploy/docs-site.md) | The manual, built off `dev` and published without a promotion: standing it up, publishing by hand, and what it must not become. |
| [The landing site](docs/deploy/landing-site.md) | The apex, the same shape of stack as the docs site: standing it up, the `www` redirect, and what it must not become. |

Certificates are shared by all six and are below.

## What runs on the box

Seven compose projects, deliberately separate:

| Project | Hostname | Files | What it is |
|---|---|---|---|
| `qassist-proxy` | — | `docker-compose.proxy.yml` | Traefik: TLS, ACME, hostname routing. Shared. |
| `qassist` | `app.qassist.run` | `docker-compose.yml` + `docker-compose.prod.yml` | [Production](docs/deploy/production.md): app + its Postgres. |
| `qassist-staging` | `staging.qassist.run` | the same two files | [Staging](docs/deploy/staging.md): the same stack, production's data swapped out. |
| `qassist-demo` | `demo.qassist.run` | the same two files | [The demo sandbox](docs/deploy/demo.md): the same stack, `AUTH_MODE=demo`. |
| `qassist-preview` | `preview.qassist.run` | the same two files | [Preview](docs/deploy/preview.md): the same stack, built on the box from a force-pushable branch. |
| `qassist-docs` | `docs.qassist.run` | `docker-compose.docs.yml` | [The docs site](docs/deploy/docs-site.md): nginx plus a builder that follows `manual/` on `dev`. Not the app at all. |
| `qassist-landing` | `qassist.run`, `www.qassist.run` | `docker-compose.landing.yml` | [The landing site](docs/deploy/landing-site.md): the same two containers following `landing/` on `dev`. Not the app either. |

Four of the seven are the same two compose files with a different `-p` and
`--env-file`. That is the design, not a coincidence: an environment is a project
name and an env file, and the overlay never learns which one it is serving.

The three that are not are the three that are not the app: the proxy, the docs
site and the landing site. **Each static site gets a file of its own precisely
because it is a different workload** — that is not a reopening of US-055's ban
on a `docker-compose.preview.yml`, which was about the same app *parameterized*,
and an overlay that knew which environment it served would still be wrong. The
docs and landing files are near-copies of each other, and that is the right
answer for two stacks that are genuinely the same workload: the alternative is
one parameterized file that has to know which site it is serving, which is the
thing US-055 ruled out.

What differs besides the env file is where each one's image comes from.
`qassist` pins an immutable `:x.y.z` cut from `main`; `qassist-staging` tracks
the mutable `:staging`, rebuilt on every push to the `staging` branch; and
`qassist-preview` runs a `qassist:preview` tag built on the box itself, with no
registry in the loop at all. That spread is the point — production moves at the
speed of a release, staging at the speed of a merge, preview at the speed of a
force-push. `qassist-docs` and `qassist-landing` run no image of ours at all:
each is stock nginx over a volume a builder fills from `dev`, so the manual and
the front page move at the speed of a push and a publish recreates nothing.

**There is no separate API hostname**, and adding one would be a mistake. One
Express process serves the built frontend and mounts the API under `/api` on the
same port, behind one router — so the endpoint CI and Stripe talk to is just
`https://<hostname>/api`, and the live view is `wss://<hostname>/ws`. The
frontend agrees by construction: it fetches relative paths and builds its socket
URL from `location.host`, which is why the same image serves any hostname with
no rebuild. Splitting the API onto `api.qassist.run` would point a second
certificate at the same process and make this the first thing in the app to need
CORS, which it currently has none of.

They meet on one external Docker network, `qassist-edge`. The proxy is its own
project so that taking an app stack down does not take everyone's TLS with it,
and so a second stack needs no change to the proxy at all — Traefik reads router
labels off containers through the Docker socket.

The app publishes **no host port**. Only Traefik binds anything (80 and 443), so
"8080 is unreachable from outside" is true by construction rather than by
firewall rule.

## Certificates

Traefik requests and renews them automatically. The store is the `acme` named
volume on the `qassist-proxy` project, and it is the only state on the box worth
backing up besides `.env` and the database. Deleting it means re-issuing every
certificate, and Let's Encrypt rate-limits that — so do not `down -v` the proxy
project casually.
