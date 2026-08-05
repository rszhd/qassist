/* ── Sections arrive ──────────────────────────────────────────────────────
   Per section, the parts that should rise, in reading order. Each gets a delay
   from its position in that list, so a section assembles top-down instead of
   appearing whole. The off state is set here rather than in the stylesheet so
   the page is fully visible if this never runs.

   Fires a little before the section's top edge (rootMargin) — waiting for a
   real intersection meant the heading had already been read by the time it
   started moving, which reads as a stutter rather than as an entrance. */

const PARTS = [
  ".kicker",
  "h2",
  ".mon-wrap",
  ".grid",
  ".host",
  ".facts",
  ".hero-actions",
  ".hero-note",
]
  .map((s) => `:scope > .wrap > ${s}`)
  .join(", ");

export function initReveal(): () => void {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};

  const observers: IntersectionObserver[] = [];

  for (const sec of document.querySelectorAll<HTMLElement>(".section")) {
    const parts = [...sec.querySelectorAll<HTMLElement>(PARTS)];
    if (!parts.length) continue;
    parts.forEach((el, i) => {
      el.dataset.rv = "off";
      el.style.transitionDelay = `${i * 70}ms`;
    });
    /* The tiles carry on from where the slab that holds them stopped. The
       delay is per-property — the tile also transitions `background` on hover,
       and a single value would hold that back by up to half a second for the
       rest of the page's life. Order follows the `transition` list on
       `.grid[data-rv] .cell`: opacity, then background. */
    const grid = sec.querySelector<HTMLElement>(":scope > .wrap > .grid");
    if (grid) {
      const base = parts.indexOf(grid) * 70 + 120;
      [...grid.children].forEach((cell, i) => {
        (cell as HTMLElement).style.transitionDelay = `${base + i * 55}ms, 0ms`;
      });
    }
    void sec.offsetWidth; /* commit the off state before it can animate */
    const observer = new IntersectionObserver(
      ([e], obs) => {
        if (!e.isIntersecting) return;
        obs.disconnect();
        parts.forEach((el) => {
          el.dataset.rv = "on";
        });
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    observer.observe(sec);
    observers.push(observer);
  }

  return () => observers.forEach((o) => o.disconnect());
}
