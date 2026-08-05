#!/bin/sh
# One publish attempt for qassist.run (US-072). Fetch, build if the landing page
# moved, install into the volume nginx serves.
#
# The loop and the sleep are in docker-compose.landing.yml; this is the body,
# and it is re-read from the clone on every iteration. So improving a publish is
# a commit to `dev` — no container is recreated and no compose file is edited.
#
# The sibling of manual/publish.sh, deliberately: the docs site and the landing
# site are the same shape of stack, and a difference between these two scripts
# should be a difference the sites actually have, not drift.
#
# Run it by hand to publish without waiting for the poll:
#   docker compose -p qassist-landing exec builder sh /src/landing/publish.sh
set -eu

SRC="${LANDING_SRC_DIR:-/src}"
OUT="${LANDING_OUT_DIR:-/dist}"
BRANCH="${LANDING_BRANCH:-dev}"
# Outside OUT, so nothing nginx serves is a state file of ours. Untracked, so
# `git checkout --force` below leaves it alone.
STAMP="$SRC/.publish-stamp"

# Astro phones home on every build otherwise, and a builder that runs unattended
# in a loop is the last place to leave that on.
export ASTRO_TELEMETRY_DISABLED=1

cd "$SRC"

# --depth 1: the builder never needs history, and a shallow fetch keeps the
# clone from growing without bound in a volume production shares a disk with.
git fetch --quiet --depth 1 origin "$BRANCH"

# The *tree* hash of landing/, not the commit. This is what makes "a push
# touching nothing under landing/ rebuilds nothing" exact rather than a diff
# against a parent the shallow clone may not have.
tree=$(git rev-parse "FETCH_HEAD:landing")

if [ "$tree" = "$(cat "$STAMP" 2>/dev/null || true)" ] && [ -f "$OUT/index.html" ]; then
  exit 0
fi

echo "publishing landing $tree from $BRANCH"
git checkout --quiet --force --detach FETCH_HEAD

cd "$SRC/landing"

# Only when the lockfile actually moved. node_modules lives in the src volume,
# so the usual publish installs nothing at all — which is also the bound on
# disk: the npm cache is dropped after each install rather than accumulating
# beside a production database.
lock=$(git rev-parse "FETCH_HEAD:landing/package-lock.json")
if [ ! -d node_modules ] || [ "$lock" != "$(cat node_modules/.lock-stamp 2>/dev/null || true)" ]; then
  echo "installing dependencies"
  npm ci --no-audit --no-fund
  npm cache clean --force >/dev/null 2>&1 || true
  printf '%s' "$lock" > node_modules/.lock-stamp
fi

npm run build

# --delete so a page removed upstream stops being served, and rsync rather than
# a wipe-and-copy because rsync replaces each file by rename: there is no moment
# where the site is half there. `.publish-stamp` is not under OUT, so nothing
# here can delete it.
rsync -a --delete dist/ "$OUT/"

printf '%s' "$tree" > "$STAMP"
echo "published $(find "$OUT" -name '*.html' | wc -l) pages"
