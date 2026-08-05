/* ── The history strips fill in ───────────────────────────────────────────
   Same one-shot-on-arrival treatment as the quickstart terminal. The strip is
   a fortnight of runs, so laying the ticks down left to right says it
   accumulated; printing all fourteen at once would read as a bar chart. The
   delay is per tick and set here rather than in nth-child rules — four rows of
   fourteen is fifty-six selectors' worth of the same arithmetic. */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* A tick's tooltip is built from the tick: its class is the verdict, its
   distance from the right-hand end times its row's cadence is when it ran. */
const ago = (h: number) =>
  h === 0 ? "latest run" : h < 24 ? `${h} h ago` : h < 336 ? `${Math.round(h / 24)} d ago` : `${Math.round(h / 168)} w ago`;

export function initMonitor(wrap: HTMLElement): () => void {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mon = wrap.querySelector<HTMLElement>(".mon");
  const monTip = wrap.querySelector<HTMLElement>(".mon-tip");
  const monCursor = wrap.querySelector<HTMLElement>(".cursor");
  if (!mon || !monTip || !monCursor) return () => {};

  const strips = [...mon.querySelectorAll<HTMLElement>(".hist")];
  let demoTick = 0; /* the scripted pointer's run token, as in the hero */
  let tipTimer = 0;
  let disposed = false;

  function tipFor(tick: Element) {
    const strip = tick.parentElement!;
    const row = tick.closest<HTMLElement>(".mon-row")!;
    const kind = tick.classList.contains("b") ? "bad" : tick.classList.contains("n") ? "none" : "ok";
    const i = [...strip.children].indexOf(tick);
    const when = kind === "none" ? "not yet" : ago((strip.children.length - 1 - i) * Number(row.dataset.step));
    const label = { ok: "✓ passed", bad: "✕ failed", none: "— no run" }[kind];

    monTip!.innerHTML = "";
    const head = document.createElement("div");
    head.className = "head";
    head.innerHTML = `<span class="v ${kind === "ok" ? "" : kind}"></span><span class="when"></span>`;
    head.children[0].textContent = label;
    head.children[1].textContent = when;
    monTip!.append(head);

    const what = document.createElement("div");
    what.className = "what";
    what.textContent = row.querySelector(".name")!.textContent;
    monTip!.append(what);

    /* Only a failure has anything more to say, and what it says is the two
       things the feature is for: what broke, and that you were told. */
    if (kind === "bad" && row.dataset.fail) {
      const why = document.createElement("div");
      why.className = "why";
      why.textContent = row.dataset.fail;
      const mail = document.createElement("div");
      mail.className = "mail";
      mail.textContent = "report emailed to 3 recipients";
      monTip!.append(why, mail);
    }

    /* Above the tick where there's room for it, below when there isn't, and
       always pulled back inside the panel's own width — the strips sit at the
       right-hand edge, so centring on the tick alone hangs it off the page. */
    monTip!.classList.add("on");
    const p = wrap.getBoundingClientRect();
    const t = tick.getBoundingClientRect();
    const w = monTip!.offsetWidth;
    const h = monTip!.offsetHeight;
    const left = Math.max(8, Math.min(t.left - p.left + t.width / 2 - w / 2, p.width - w - 8));
    const above = t.top - p.top - h - 10;
    monTip!.style.left = `${left}px`;
    monTip!.style.top = `${above < -8 ? t.bottom - p.top + 10 : above}px`;
  }

  const hideTip = () => monTip.classList.remove("on");

  /* Hover the strip, not the tick: pick whichever tick the pointer is nearest
     on the horizontal axis. */
  const onMove = (strip: HTMLElement) => (e: PointerEvent) => {
    demoTick++; /* a real hand is here; drop the demo */
    monCursor.classList.remove("show");
    const ticks = [...strip.children];
    let best = ticks[0];
    let d = Infinity;
    for (const tick of ticks) {
      const r = tick.getBoundingClientRect();
      const dx = Math.abs(e.clientX - (r.left + r.width / 2));
      if (dx < d) {
        d = dx;
        best = tick;
      }
    }
    tipFor(best);
    /* A finger never leaves, so nothing would take the tooltip away again. */
    clearTimeout(tipTimer);
    if (e.pointerType !== "mouse") tipTimer = window.setTimeout(hideTip, 2600);
  };

  const offs: Array<() => void> = [];

  /* A hand anywhere over the panel yields the demo to it — not just one over a
     strip. Two cursors moving at once is the thing to avoid. When the hand goes
     away and stays away, the loop picks itself back up, so a passing reader
     doesn't leave the panel dead for whoever scrolls past next. */
  let idleTimer = 0;
  const onEnter = () => {
    clearTimeout(idleTimer);
    demoTick++;
    monCursor.classList.remove("show", "tap");
    /* Whatever the demo was reading is stale the moment a hand arrives — the
       strip's own pointermove puts back a tooltip for the tick they're on. */
    hideTip();
  };
  const onLeave = () => {
    clearTimeout(idleTimer);
    if (!reduced) idleTimer = window.setTimeout(monDemo, 4000);
  };
  wrap.addEventListener("pointerenter", onEnter);
  wrap.addEventListener("pointerleave", onLeave);
  offs.push(() => {
    wrap.removeEventListener("pointerenter", onEnter);
    wrap.removeEventListener("pointerleave", onLeave);
  });

  strips.forEach((strip) => {
    const move = onMove(strip);
    strip.addEventListener("pointermove", move);
    strip.addEventListener("pointerleave", hideTip);
    offs.push(() => {
      strip.removeEventListener("pointermove", move);
      strip.removeEventListener("pointerleave", hideTip);
    });
  });

  /* Once the strips are drawn, the pointer walks over to each red tick and reads
     it — the panel is otherwise a picture, and this is the one gesture that says
     the history is something you can ask questions of. Both failures get a
     visit, because the second one is a different kind of breakage and the walk
     between them is what says you can ask this of any run. The walk repeats, so
     arriving at the section late still shows it, and it yields the moment a real
     pointer arrives — the demo is an offer, and while somebody is taking it the
     panel is theirs. */
  async function monDemo() {
    const mine = ++demoTick;
    const targets = [...mon!.querySelectorAll(".hist i.b")];
    if (!targets.length) return;
    const live = () => !disposed && demoTick === mine;

    /* Off-screen the walk is invisible, so it waits rather than running down —
       otherwise scrolling back lands you in the middle of a gesture. */
    async function onScreen() {
      while (live() && !inView) await sleep(400);
      return live();
    }

    for (;;) {
      if (!(await onScreen())) return;

      /* Measured per lap: a resize between laps moves the ticks, and the
         tooltip itself shifts nothing, so one pass holds for the lap. */
      const p = wrap.getBoundingClientRect();
      const spots = targets.map((target) => {
        const t = target.getBoundingClientRect();
        return { target, x: t.left - p.left + t.width / 2, y: t.top - p.top + t.height / 2 };
      });

      /* Each lap starts with the pointer entering from below-left again. */
      monCursor!.style.transition = "none";
      monCursor!.style.transform = `translate(${spots[0].x - 46}px, ${spots[0].y + 62}px)`;
      void monCursor!.offsetWidth;
      monCursor!.style.transition = "";
      monCursor!.classList.add("show");
      await sleep(180);
      if (!live()) return;

      for (const [i, spot] of spots.entries()) {
        /* The tap is a one-shot animation, so it has to be taken off and the
           removal committed before it will play a second time. */
        monCursor!.classList.remove("tap");
        void monCursor!.offsetWidth;
        monCursor!.style.transform = `translate(${spot.x}px, ${spot.y}px)`;
        await sleep(620);
        if (!live()) return;

        monCursor!.classList.add("tap");
        tipFor(spot.target);
        await sleep(3600);
        if (!live()) return;

        /* Between reads the tooltip goes away, so the pointer travels over the
           strips rather than dragging a panel across them. */
        if (i < spots.length - 1) hideTip();
      }

      hideTip();
      monCursor!.classList.remove("show", "tap");
      /* A beat of stillness between laps, so the panel reads as a panel again
         before the hand comes back. */
      await sleep(2400);
      if (!live()) return;
    }
  }

  let observer: IntersectionObserver | undefined;
  let inView = false;
  if (!reduced) {
    mon.classList.add("armed");
    strips.forEach((strip, row) => {
      [...strip.children].forEach((tick, i) => {
        (tick as HTMLElement).style.transitionDelay = `${row * 80 + i * 30}ms`;
      });
    });
    void mon.offsetWidth; /* commit the hidden state before it can animate */
    mon.classList.add("ready");
    let started = false;
    observer = new IntersectionObserver(
      ([e]) => {
        inView = e.isIntersecting;
        if (!inView || started) return;
        started = true;
        mon.classList.add("in");
        setTimeout(monDemo, 1150); /* after the last tick has landed */
      },
      { threshold: 0.3 },
    );
    observer.observe(mon);
  }

  return () => {
    disposed = true;
    demoTick++;
    clearTimeout(tipTimer);
    clearTimeout(idleTimer);
    observer?.disconnect();
    offs.forEach((off) => off());
  };
}
