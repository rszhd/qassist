"""Measure the served page at three widths: no horizontal overflow, fonts
actually loaded, and nothing colliding.

Wants a server rather than the file:// page it used to read, so run one first
— `npm run dev`, or `npm run build && npm run preview` to check what ships.
Point it elsewhere with CHECK_URL (https://qassist.run, say).

Screenshots land next to this file as shot-<width>.png.
"""
import os
import pathlib
import sys
from playwright.sync_api import sync_playwright

url = os.environ.get("CHECK_URL", "http://localhost:3000")
here = pathlib.Path(__file__).parent
WIDTHS = [1440, 1024, 390]

probe = """() => {
  const de = document.documentElement;
  const overflow = [...document.querySelectorAll('body *')]
    .filter(el => el.getBoundingClientRect().right > de.clientWidth + 1)
    .map(el => el.tagName + '.' + el.className + ' @' + Math.round(el.getBoundingClientRect().right))
    .slice(0, 6);
  const f = n => getComputedStyle(document.querySelector(n));
  const h1 = document.querySelector('h1').getBoundingClientRect();
  return {
    scrollW: de.scrollWidth,
    clientW: de.clientWidth,
    pageH: Math.round(de.scrollHeight),
    overflow,
    h1Family: f('h1').fontFamily.split(',')[0],
    h1Size: f('h1').fontSize,
    h1Lines: Math.round(h1.height / parseFloat(f('h1').lineHeight)),
    monoFamily: f('.stage-url').fontFamily.split(',')[0],
    navH: Math.round(document.querySelector('.nav').getBoundingClientRect().height),
    demoCols: getComputedStyle(document.querySelector('.demo')).gridTemplateColumns,
    gridCols: getComputedStyle(document.querySelector('.grid')).gridTemplateColumns,
  };
}"""

fail = False
with sync_playwright() as p:
    b = p.chromium.launch()
    for w in WIDTHS:
        pg = b.new_page(viewport={"width": w, "height": 900})
        pg.goto(url, wait_until="load")
        # Everything below is driven by effects that run from the page's module
        # scripts, and the served HTML carries none of it. `armed` goes on the
        # terminal from initTerminal, so it is the cheapest proof that those
        # scripts have run — without waiting for it the walk races the page and
        # the observers are armed behind it.
        pg.wait_for_selector(".term.armed", timeout=15000)
        pg.wait_for_timeout(400)
        # Sections arrive on an IntersectionObserver, so a page that has never
        # scrolled has never shown most of itself — full_page alone shoots the
        # off state and comes back blank below the fold. Walk it a viewport at
        # a time to fire every observer, then settle at the top.
        # behavior:'instant' overrides the page's own `scroll-behavior: smooth`
        # — left to animate, the walk never reaches the bottom in time and the
        # last sections stay in their off state.
        for y in range(0, pg.evaluate("document.documentElement.scrollHeight"), 700):
            pg.evaluate(f"scrollTo({{top: {y}, behavior: 'instant'}})")
            pg.wait_for_timeout(120)
        pg.evaluate("scrollTo({top: 0, behavior: 'instant'})")
        pg.wait_for_timeout(900)
        m = pg.evaluate(probe)
        bad = m["scrollW"] > m["clientW"] or m["overflow"]
        fail = fail or bad
        print(f"\n── {w}px {'FAIL' if bad else 'ok'}")
        for k, v in m.items():
            print(f"   {k:12} {v}")
        pg.screenshot(path=str(here / f"shot-{w}.png"), full_page=(w == 1440))
        pg.close()
    b.close()

sys.exit(1 if fail else 0)
