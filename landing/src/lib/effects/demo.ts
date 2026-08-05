/* ── The hero demo actually runs ──────────────────────────────────────────
   The brief writes itself, the screencast changes page, the steps stream in,
   the judge returns. Same shape as a real session, on a loop — and the loop
   runs the same session three ways, because what the reader brings (a goal, a
   workflow, a document they already had) is the thing the hero is arguing about.

   This is scripted choreography rather than state — a typing cadence, a
   pointer path and a dozen class flips per run — so it drives the DOM the hero
   rendered instead of re-rendering it. React owns the markup; this owns the
   timeline. The brief's own lines are the one exception: which lines exist is
   part of the timeline, so they are built here. */
import { CASES, type Case, originOf } from "@/lib/cases";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cssVar = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

export function initDemo(hero: HTMLElement): () => void {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const q = <T extends Element>(sel: string) => hero.querySelector<T>(sel)!;

  const demo = q<HTMLElement>(".demo");
  const elUrl = q<HTMLElement>("#typeUrl");
  const elBrief = q<HTMLElement>("#typeBrief");
  const elBriefLabel = q<HTMLElement>("#briefLabel");
  const elStageUrl = q<HTMLElement>(".stage-url");
  const elFeed = q<HTMLElement>(".feed");
  const elLabel = q<HTMLElement>("#runLabel");
  const elRun = q<HTMLButtonElement>(".run-btn");
  const elReplay = q<HTMLButtonElement>(".replay");
  const elCursor = q<HTMLElement>(".cursor");
  const elLoad = q<HTMLElement>(".stage-load");
  const elViewport = q<HTMLElement>(".viewport");
  const scenes = [...hero.querySelectorAll<HTMLElement>(".scene")];
  const beats = [...hero.querySelectorAll<HTMLElement>(".flow > li")];

  /* The three headings above the stage are the run's own progress bar: compose,
     run, judge. Nothing else knows which beat we're on, so the run says so. */
  const beat = (i: number) =>
    beats.forEach((b, n) => {
      b.classList.toggle("on", n === i);
      b.classList.toggle("done", n < i);
    });

  let token = 0; /* every run carries one; a stale run notices and stops */
  let current = 0;
  let running = false;
  let skip = false; /* the reader pressed Run — stop typing and get on with it */
  let disposed = false;

  const live = (mine: number) => !disposed && token === mine;

  function scene(name: string | null) {
    scenes.forEach((s) => s.classList.toggle("on", s.dataset.scene === name));
    elViewport.classList.toggle("blank", !name);
  }

  /* Typing at a fixed interval reads as a marquee. Real hands vary, rest on the
     space bar and stop dead at a full stop, so the delay does too. */
  async function type(el: HTMLElement, text: string, base: number, mine: number) {
    for (let i = 1; i <= text.length; i++) {
      if (!live(mine)) return false;
      if (skip) {
        el.textContent = text;
        return true;
      }
      el.textContent = text.slice(0, i);
      const c = text[i - 1];
      let d = base * (0.55 + Math.random());
      if (c === " ") d += base * 0.45;
      if (c === ",") d += base * 3;
      if (c === ".") d += base * 5;
      await sleep(d);
    }
    return true;
  }

  /* ── The brief ─────────────────────────────────────────────────────────────
     One field, three different objects in it. The caret is a single element
     that moves into whichever line is being typed, so a four-line workflow
     reads as one hand working down the list rather than as four fields. */
  const caret = document.createElement("span");
  caret.className = "caret";
  caret.dataset.for = "brief";

  function briefLine() {
    const line = document.createElement("span");
    line.className = "line";
    const txt = document.createElement("span");
    line.append(txt);
    elBrief.append(line);
    return { line, txt };
  }

  function docChip(c: Case) {
    const chip = document.createElement("span");
    chip.className = "doc-chip";
    const name = document.createElement("span");
    name.textContent = c.doc!.name;
    const kind = document.createElement("em");
    kind.textContent = c.doc!.kind;
    chip.append(name, kind);
    elBrief.append(chip);
    return chip;
  }

  /* The mode owns the composer's label and the first flow beat as well as the
     field, because "Describe the goal" is wrong for a run that was handed a
     release checklist. */
  function dress(c: Case) {
    elBriefLabel.textContent = c.field;
    elBrief.dataset.kind = c.mode;
    elBrief.textContent = "";
    beats[0].textContent = c.beat;
  }

  /* Typed for a goal or a workflow; attached for a document. Nobody retypes an
     SOP they already have, so that mode drops the file in and brings up the
     criteria it read out of it instead of pretending to author them. */
  async function writeBrief(c: Case, mine: number) {
    if (c.doc) {
      demo.dataset.typing = "none";
      const chip = docChip(c);
      requestAnimationFrame(() => chip.classList.add("in"));
      await sleep(skip ? 120 : 560);
      for (const text of c.lines) {
        if (!live(mine)) return false;
        const { line, txt } = briefLine();
        txt.textContent = text;
        requestAnimationFrame(() => line.classList.add("in"));
        await sleep(skip ? 60 : 280);
      }
      return true;
    }

    demo.dataset.typing = "brief";
    for (let i = 0; i < c.lines.length; i++) {
      if (!live(mine)) return false;
      const { line, txt } = briefLine();
      line.classList.add("in");
      line.append(caret);
      if (!(await type(txt, c.lines[i], 15, mine))) return false;
      if (i < c.lines.length - 1) await sleep(skip ? 40 : 220);
    }
    return true;
  }

  /* The finished brief, with no timeline: what reduced motion and a repaint
     between runs both want. */
  function fillBrief(c: Case) {
    dress(c);
    if (c.doc) docChip(c).classList.add("in");
    c.lines.forEach((text) => {
      const { line, txt } = briefLine();
      txt.textContent = text;
      line.classList.add("in");
    });
  }

  /* ── The pointer ───────────────────────────────────────────────────────── */
  const cursorTo = (x: number, y: number) => {
    elCursor.style.transform = `translate(${x}px, ${y}px)`;
  };

  function cursorAt(target: Element) {
    const vp = elViewport.getBoundingClientRect();
    const r = target.getBoundingClientRect();
    /* Land inside the left half of a wide control rather than dead centre —
       that's where a hand goes, and dead centre on a full-width input looks
       placed rather than aimed. */
    cursorTo(r.left - vp.left + Math.min(r.width / 2, 54), r.top - vp.top + r.height / 2);
  }

  /* Drop the pointer in without a 500ms slide from the stage's top-left corner. */
  function cursorPark() {
    const vp = elViewport.getBoundingClientRect();
    elCursor.style.transition = "none";
    cursorTo(vp.width * 0.52, vp.height * 0.86);
    void elCursor.offsetWidth;
    elCursor.style.transition = "";
  }

  function tap(target: Element) {
    elCursor.classList.remove("tap");
    void elCursor.offsetWidth; /* restart the animation on a repeat target */
    elCursor.classList.add("tap");
    target.classList.add("hit");
    setTimeout(() => target.classList.remove("hit"), 280);
  }

  /* Navigation: the loading bar sweeps and the URL flares, the way the real
     screencast's chrome does when the agent moves pages. */
  function navigated() {
    elLoad.animate(
      [
        { transform: "scaleX(0)", opacity: 1 },
        { transform: "scaleX(.65)", opacity: 1, offset: 0.55 },
        { transform: "scaleX(1)", opacity: 0 },
      ],
      { duration: 620, easing: "cubic-bezier(.2,.8,.3,1)" },
    );
    elStageUrl.animate([{ color: cssVar("--accent-hi") }, { color: cssVar("--muted") }], 620);
  }

  function stepRow(i: number, text: string) {
    const row = document.createElement("div");
    row.className = "step";
    row.innerHTML = `<span class="n">0${i + 1}</span><span></span>`;
    row.lastElementChild!.textContent = text;
    return row;
  }

  function verdictRow(c: Case) {
    const [kind, text] = c.verdict;
    const el = document.createElement("span");
    el.className = "verdict" + (kind === "fail" ? " bad" : "");
    el.textContent = (kind === "fail" ? "✕ " : "✓ ") + text;
    return el;
  }

  /* Build the whole feed up front and hide it. The rows still occupy their
     height, so the stage is its final size from the first frame — appending
     them as they arrived grew the hero and shoved the page down five times a
     run. */
  function prepare(c: Case) {
    elFeed.querySelectorAll(".step, .verdict").forEach((el) => el.remove());
    const rows = c.steps.map(([, , text], i) => stepRow(i, text));
    rows.forEach((r) => elFeed.append(r));
    const v = verdictRow(c);
    elFeed.append(v);
    return { rows, v };
  }

  /* Every case is five steps and a verdict, so on a laptop they all come out the
     same height and reserving the playing one's was enough. At a phone's width
     they don't: a step's line wraps in one case and not in another, and the loop
     moving between them grew and shrank the frame by a line or two every twenty
     seconds — the shift the reserve exists to prevent, arriving by the one route
     it didn't cover. So reserve the tallest of the three rather than the one
     that is playing.

     Measured per run rather than from a resize listener, the way the monitoring
     strip re-measures per lap: the feed is rebuilt at the top of every run
     anyway, so this is the one moment the measurement costs nothing, and a phone
     rotated since the last run is picked up on the way past. */
  function reserveFeed() {
    elFeed.style.minHeight = "0";
    const tallest = CASES.reduce((h, c) => {
      prepare(c);
      return Math.max(h, elFeed.getBoundingClientRect().height);
    }, 0);
    elFeed.style.minHeight = `${Math.ceil(tallest)}px`;
  }

  function paintFinal(c: Case) {
    elUrl.textContent = c.url;
    fillBrief(c);
    elStageUrl.textContent = originOf(c) + c.steps.at(-1)![0];
    scene(c.steps.at(-1)![1]);
    reserveFeed();
    const { rows, v } = prepare(c);
    rows.forEach((r) => r.classList.add("done", "in"));
    v.classList.add("in");
    demo.dataset.phase = "done";
    demo.dataset.typing = "none";
    elLabel.textContent = "Run finished";
    beat(2);
  }

  const hitsIn = (name: string) => [...hero.querySelectorAll<HTMLElement>(`.scene[data-scene="${name}"] [data-hit]`)];

  async function play(index: number) {
    const mine = ++token;
    const c = CASES[index];
    current = index;
    running = true;
    skip = false;

    if (reduced) {
      paintFinal(c);
      return;
    }

    demo.dataset.phase = "idle";
    demo.dataset.typing = "none";
    elLabel.textContent = "Run test";
    elUrl.textContent = "";
    elStageUrl.textContent = "about:blank";
    dress(c);
    reserveFeed();
    const { rows, v } = prepare(c);
    beat(0);
    scene(null); /* about:blank should look like about:blank — the first
                    navigation is then something the reader sees happen */
    await sleep(460);
    if (!live(mine)) return;

    demo.dataset.typing = "url";
    if (!(await type(elUrl, c.url, 24, mine))) return;
    await sleep(skip ? 90 : 240);
    if (!(await writeBrief(c, mine))) return;
    demo.dataset.typing = "none";
    await sleep(skip ? 160 : 480);
    if (!live(mine)) return;

    cursorPark();
    demo.dataset.phase = "running";
    elLabel.textContent = "Running";
    beat(1);
    const origin = originOf(c);

    /* One step = navigate, reach, tap, report. Reporting last is what makes the
       feed line read as a record of something that happened rather than as a
       caption for something about to. */
    for (let i = 0; i < c.steps.length; i++) {
      if (!live(mine)) return;
      const [path, sceneName] = c.steps[i];

      if (elStageUrl.textContent !== origin + path) {
        elStageUrl.textContent = origin + path;
        navigated();
      }
      scene(sceneName);
      await sleep(380);
      if (!live(mine)) return;

      const hits = hitsIn(sceneName);
      const target = hits[i % hits.length];
      if (target) cursorAt(target);
      await sleep(540);
      if (!live(mine)) return;
      if (target) tap(target);
      await sleep(200);
      if (!live(mine)) return;

      rows[i].classList.add("in", "now");
      if (i) rows[i - 1].classList.replace("now", "done");
      await sleep(320);
    }

    if (!live(mine)) return;
    rows.at(-1)!.classList.replace("now", "done");
    v.classList.add("in");
    demo.dataset.phase = "done";
    elLabel.textContent = "Run finished";
    beat(2);

    await sleep(4000);
    if (!live(mine)) return;
    play((index + 1) % CASES.length);
  }

  /* ── Wiring ────────────────────────────────────────────────────────────── */
  const offs: Array<() => void> = [];
  /* DocumentEventMap rather than HTMLElementEventMap: it is a superset that
     also carries `visibilitychange`, which only the document fires. */
  const on = <K extends keyof DocumentEventMap>(
    el: HTMLElement | Document,
    ev: K,
    fn: (e: DocumentEventMap[K]) => void,
  ) => {
    el.addEventListener(ev, fn as EventListener);
    offs.push(() => el.removeEventListener(ev, fn as EventListener));
  };

  on(elReplay, "click", () => play(current));

  /* The most clickable thing in the composer should do something: cut the
     typing short mid-compose, start the run again once it has finished. */
  on(elRun, "click", () => {
    if (reduced) {
      paintFinal(CASES[current]);
      return;
    }
    if (demo.dataset.phase === "done") play(current);
    else skip = true;
  });

  /* Don't run the loop to an empty room — off-screen or in a background tab,
     drop the run rather than animate at nobody. */
  let observer: IntersectionObserver | undefined;
  if (reduced) {
    paintFinal(CASES[0]);
  } else {
    reserveFeed();
    prepare(CASES[0]); /* the stage is full height before the first run starts */
    let inView = false;
    const sync = () => {
      const go = inView && !document.hidden;
      if (go && !running) play(current);
      else if (!go && running) {
        running = false;
        token++;
      }
    };
    observer = new IntersectionObserver(
      ([e]) => {
        inView = e.isIntersecting;
        sync();
      },
      { threshold: 0.25 },
    );
    observer.observe(demo);
    on(document, "visibilitychange", sync);
  }

  return () => {
    disposed = true;
    token++;
    observer?.disconnect();
    offs.forEach((off) => off());
  };
}
