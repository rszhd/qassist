/* ── The page surface ─────────────────────────────────────────────────────
   What the graph paper became. The sheet was a repeating tile, so it had a
   pitch and nothing else: no centre, no direction, no edge, and every cell
   identical to the one beside it. Type set over it sat *inside* a cell, and
   at fractional display scaling a 1px gradient rule lands mid-device-pixel
   and gets averaged across two, so half the lines arrived at half weight and
   the whole field read as a dirty texture rather than as drawn lines.

   This is drawn instead of tiled: the paths agents took through a page, left
   behind like exposure trails, with a small ring wherever something was
   clicked. Curves rather than rules, so they run counter to the type and the
   headline reads across the surface instead of within it. Nothing repeats, so
   there is no pitch to notice and no lattice to land on.

   Deterministic. The seed is fixed per surface, so the field is identical on
   every load — and the two numbers in Hero.tsx and CallToAction.tsx are chosen
   rather than typed, which is the part worth knowing before editing either.

   Reseeding on every visit is the obvious idea here, and it was tried: the
   traces are meant to read as the paths some agents happened to take, so a
   fixed set of them is a drawing of that rather than an instance of it. What
   sinks it is the collision rate. Everything random in here is bounded —
   stratified starts, depth running with position, density following height,
   pigment at fixed ranks — so the seed picks between arrangements of the same
   field and never between a good field and a broken one. But "not broken" is a
   lower bar than this surface has to clear. Rendered as a contact sheet, a
   little under half of a dozen seeds put a curve or a click ring somewhere in
   the headline's own block: one landed a node on the dot of an `i`. None of
   them look like a bug. They look like a page that was not quite art-directed,
   which is the more expensive kind of wrong for a landing page to be, and it
   is a coin flip on every visit.

   So the hero's seed is measured rather than liked. Two hundred thousand of
   them were drawn at the hero's real proportions and scored on three things:
   ink inside the headline and button rows, which is the thing to avoid; ink
   across the band the mask actually shows, which is the thing to want; and how
   evenly that ink falls across the band — six columns by four rows, scored on
   how many cells come back empty and on how far left and right, top and
   bottom, are out of balance.

   That third number is the one that was added last, and it is what the whole
   sweep turns on. Ink over type is a filter and almost everything passes it or
   fails it outright; balance is what separates a field from a corner full of
   lines. 158 seeds came back clean, and 124925 wins on every term of it —
   nothing empty that reads as a hole, and the pigmented traces running the
   band on either side of one another rather than any of them leaving the
   frame.

   That scoring pass is also the procedure for changing it, and the reason to
   re-run rather than re-guess: anything that shifts the geometry — `density`,
   `band`, the waypoint scatter, the mask ramps, the headline's own measure or
   its font — moves traces relative to type, and a seed is only good against
   the layout it was chosen for. This one replaced 91, which was itself
   measured, and was still the second-best seed of four thousand under the new
   score when it was retired: it did not stop being a good arrangement, the box
   it was arranged for stopped existing. Treat this number as art, not as
   configuration.

   The closing surface's seed is held to a much looser standard, because its
   geometry lets it be: flipped, its canvas top is the page's bottom edge, so
   the only part that survives the mask is the band behind and below the CTA
   panel — and the panel is opaque. The heading sits far outside anything that
   is drawn. Nothing there can collide with type.

   Three traces carry pigment, and which three is fixed rather than drawn. A
   trace is a run, and a run ends in a verdict, so the field says so: one path
   in the page's pass green, one in its fail red, one in its accent blue. The
   rest stay white, and that ground is what keeps the three readable as marks
   rather than as a palette.

   Two of five is the ratio that argument was written for, and three of five is
   the most it survives. What holds it together is that the pigment sits in the
   *middle* of the depth order and the neutrals hold both ends of it: the
   nearest trace in the field is white and so is the furthest, so the coloured
   ones are found between a ground and a foreground rather than being the field
   themselves. A fourth would take one of those ends, and at that point the
   surface has a colour scheme instead of three marks on it.

   The earlier version of this had no pigment at all, and the argument then
   was that the accent means *live* and nothing down here is: a trace with a
   glow at its tip read as a second live marker competing with the demo three
   hundred pixels above it. That still holds, and it is why these are dim and
   static and thin. Nothing here pulses, nothing has a hot tip, and all three
   sit far under the LIVE dot's strength — they are the colour of a verdict
   that was reached, not of a run in progress. */

type Options = {
  /* Fixed per surface, and chosen — see the note at the top of the file before
     changing either of them. Two surfaces on the page, two seeds, so the
     closing field is the same construction rather than the same picture. */
  seed: number;
  /* The closing surface hangs off the bottom of its section rather than the
     top of the page, so its traces are laid out from the bottom up. */
  flip?: boolean;
  /* How much of the canvas the field is *composed* across, as a fraction of
     its height. The canvas still covers the whole box — this only decides
     where the traces are laid out inside it.

     It exists because the hero's canvas is not the hero's floor. The canvas is
     the full 1186px of it; the demo panel is opaque and starts 591px down, and
     the horizontal mask has already faded the two gutters beside it to nothing
     by the time they clear the panel's edges. So the bottom half of that box
     was drawing a field nobody could see: six of eight traces, both of the
     pigmented pair among them, laid out entirely behind the product shot. What
     reached the eye was the two traces that happened to start highest, which is
     why the field read as crowded into the top corner with an empty middle —
     it was not a composition, it was the top edge of one.

     Composed into the band instead, the same eight-trace construction lands
     where it is looked at: the depth range, the rings and both coloured traces
     are all in the part of the page that is actually a floor. */
  band?: number;
};

/* mulberry32 — small, fast, and stable across engines, which matters because
   the field has to be byte-identical wherever it is drawn. Neighbouring seeds
   also give unrelated fields, which is what makes a candidate sweep worth
   running: incrementing the number explores, it does not nudge. */
function rng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Point = [number, number];
/* A path and how near it is. Depth is the whole reason the field reads as
   drawn rather than as a wash — see `paint`. */
type Trace = { pts: Point[]; depth: number };

/* How many traces cross the field, as a density rather than a count. It was a
   flat six, which is a number that only works for one box: the hero's surface
   is around 1200px tall on a desktop and twice that on a phone, where the demo
   stacks, and six paths stretched over 2400px is four visible curves and a lot
   of empty floor. One roughly every 145px keeps the field looking like the
   same field at every width. The floor is for the short boxes — the closing
   surface, and the hero's band since it became one — whose whole height is
   only ever a few hundred pixels; the ceiling is where a drawn field starts
   reading as hatching.

   Five and not the six it was. The floor is now doing most of the deciding
   rather than the pitch, because both surfaces that hit it are shallow, and at
   six the hero's 546px band is a trace every 91px — well inside the pitch the
   rest of the rule was written to hold. It is also what the seed sweep says:
   clean fields at six are three in twenty thousand, at five they are eight
   times as common, and the best of the larger set is a better field by every
   number the sweep scores. */
const density = (h: number) => Math.max(5, Math.min(16, Math.round(h / 145)));

/* The three pigmented traces, placed by their position in the depth order — a
   quarter of the way up it, just under halfway, and about three quarters — so
   every surface gets exactly one of each at the same three distances whatever
   its seed drew, and whatever `density` decided. None is at either end of the
   order, which belongs to the neutrals: the brightest thing in a background
   should not be the coloured thing in it, and neither should the faintest.

   The order is the verdict read backwards. Green sits furthest away because a
   pass is what most runs do and the least worth pointing at, red in front of
   it, and blue nearest of the three — a failure is the smaller note than the
   run itself. At five traces this fills ranks 1, 2 and 3 and leaves 0 and 4
   white, which is the arrangement the note at the top of the file is about.

   The values are --ok, --bad and --accent, read out of the tokens by hand —
   this draws to a canvas, which takes no custom properties.

   Gain is why this is a table and not three colour strings. A coloured line at
   the alpha a white one uses is not the same brightness: against black this
   blue carries about a third of white's luminance and the red closer to a
   quarter, so matched on paper they arrive as traces that have quietly faded
   out. The gain buys that difference back, and it is per-hue for the same
   reason — the red needs more of it than the blue.

   The green does not follow from its hue, and is the one number here that is
   compensating for something else. It is the brightest of the three before any
   correction at all and on luminance alone would want the least, around 1.6 —
   but depth runs with position, so the far end of the order is also the low
   end of the band, and the low end of the band is where the mask has already
   started its ramp. Set by hue it arrived at about a third of the blue's
   weight on the page: not a quiet trace, an absent one. 2.0 puts it back to
   roughly two thirds, which is where it should sit. Quietest of the three and
   deliberately so — this page holds that a wall of green outshouts the failure
   it exists to make visible — but present. */
const TINTS = [
  { at: 0.25, rgb: "72,185,132", gain: 2.0 },
  { at: 0.45, rgb: "255,97,102", gain: 2.1 },
  { at: 0.78, rgb: "91,156,255", gain: 1.7 },
];

/* Each path enters off the left edge and leaves past the right. Waypoints are
   where the agent stopped and did something; the curve between them is how it
   got there. */
function plot(w: number, h: number, rnd: () => number): Trace[] {
  const count = density(h);
  const paths: Trace[] = [];
  for (let p = 0; p < count; p++) {
    let x = -0.12 * w + rnd() * 0.15 * w;
    /* Starts are stratified down the height rather than drawn at random: n
       random draws clump, and the surface has to carry the whole field. */
    let y = ((p + 0.5) / count + (rnd() - 0.5) * 0.22) * h;
    const pts: Point[] = [[x, y]];
    const n = 4 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      /* Step sized so a full path spans about one screen width and bleeds off
         both edges. Wider steps and the later waypoints all fall off-canvas,
         taking their click rings with them. */
      x += (0.13 + rnd() * 0.15) * w;
      /* Bounded by the smaller of the two, which for a long time meant the
         width. Against h alone this was a swing of ±21% of the box, which on a
         desktop hero is a gentle drift and on a 2400px phone hero is a 500px
         lurch between one waypoint and the next — the same code drawing lazy
         curves at one size and a zigzag at another. Tied to w the curve keeps
         its shape, and a tall box gets more traces rather than more violent
         ones.

         The floor of the two is what it wants, though, and only a shallow box
         shows the difference. A field composed into a 550px band with a ±300px
         swing in it is not a set of paths across a surface, it is a set of
         paths bouncing off its edges: every trace crosses every other one and
         the clamp at ±8% flattens whatever is left against the top and bottom.
         Same rule stated the other way round — the wander never exceeds the
         box — and both ends of the range behave. */
      y += (rnd() - 0.5) * 0.42 * Math.min(w, h);
      y = Math.max(-0.08 * h, Math.min(1.08 * h, y));
      pts.push([x, y]);
    }
    /* Depth runs with y: the traces that start high in the canvas are the near
       ones. That is worth stating because it looks like the wrong choice — a
       strength gradient down the field — and it is the right one here, because
       of where the two masks put their visible ends. The hero's fades out
       downward from 52%; the closing surface is drawn flipped, so its canvas
       top is the page's bottom edge, which is the end *its* mask holds at full.
       Canvas-top is the part you can see on both. Putting the near traces
       anywhere else, which is what an artfully scattered order did, spent the
       whole bright end of the range behind the demo stage. */
    paths.push({ pts, depth: 1 - (p + rnd()) / count });
  }
  /* Far first. Where two traces cross, the near one has to be the one that
     looks unbroken. */
  return paths.sort((a, b) => a.depth - b.depth);
}

/* Catmull-Rom through the waypoints, as beziers. A polyline through the same
   points reads as a chart; the whole value of this surface is that it moves
   the way a pointer does. */
function stroke(ctx: CanvasRenderingContext2D, pts: Point[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6,
      p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6,
      p2[1] - (p3[1] - p1[1]) / 6,
      p2[0],
      p2[1],
    );
  }
  ctx.stroke();
}

function nodes(ctx: CanvasRenderingContext2D, pts: Point[], r: number) {
  /* Interior waypoints only. The first and last are where the path entered
     and left the frame, which is not a place anything was clicked. */
  for (let i = 1; i < pts.length - 1; i++) {
    ctx.beginPath();
    ctx.arc(pts[i][0], pts[i][1], r, 0, Math.PI * 2);
    /* Punched out of the trace before the ring goes down, in the page's own
       black. A ring drawn straight over the line it sits on has the line
       running through it, so it reads as a bead threaded onto a wire; cleared
       first, it reads as what it is — the path stopping somewhere. This is
       also what stops the two strokes compounding at the crossing, which at
       the new strengths was the one place the field went bright enough to
       notice as a dot. */
    ctx.fillStyle = "#000";
    ctx.fill();
    ctx.stroke();
  }
}

function paint(ctx: CanvasRenderingContext2D, w: number, h: number, opts: Options) {
  const paths = plot(w, h * (opts.band ?? 1), rng(opts.seed));

  ctx.lineCap = "round";

  const pigment = TINTS.map((t) => Math.round(t.at * (paths.length - 1)));

  paths.forEach(({ pts, depth }, rank) => {
    const tint = TINTS[pigment.indexOf(rank)];
    const rgb = tint ? tint.rgb : "255,255,255";
    const gain = tint ? tint.gain : 1;

    /* Strength is a range, and that is the change that makes the surface
       read. Every trace used to be drawn at one value — 7% white, 1px, the
       same for all six — and a field where every line is identical has no
       depth to see: it averages out to a flat grey haze at the distance
       anyone actually looks at a background from, and the only way to make a
       haze more present is to make it brighter, which is how a background
       starts competing with the type on it.

       Drawn as a range instead, the near traces roughly double the old
       strength and the far ones sit at half of it, which averages out to a
       shade under where the flat value was: the page is fractionally darker
       behind the headline than it used to be, and reads as more present, and
       those are the same fact. The bright ones are what you see; the dim ones
       are what makes them read as near rather than as loud.

       Set well below where this first landed. Doubling the top of the range
       was the change that made the field visible, and it kept going until the
       traces were competing with the headline for the eye — a floor is
       something you notice after the words, not instead of them. It is easy to
       overshoot here, because a background always looks too quiet while you
       are staring straight at it and never does in the corner of the eye,
       which is where it is actually seen.

       Alpha is eased rather than linear so the range is bottom-weighted: most
       traces sit near the floor and only the last one or two come forward.
       Spread evenly, eight equally-spaced strengths read as eight versions of
       one line rather than as a few objects at different distances. */
    const near = Math.pow(depth, 1.7);
    const alpha = (0.032 + near * 0.098) * gain;
    ctx.lineWidth = 0.7 + near * 0.85;
    ctx.strokeStyle = `rgba(${rgb},${alpha.toFixed(3)})`;
    stroke(ctx, pts);

    /* The rings carry the same depth, and carry it harder: a click is the
       event on a trace worth seeing, and at the far end a ring drawn at its
       path's own alpha disappears entirely. Roughly double, and sized with it
       — a near ring is 5.4px against a far one's 2.8, which is the difference
       between a stop you can see and a thickening of the line.

       The ceiling rises for the pigmented pair for the reason the gain exists:
       a ring is the smallest mark in the field, and the neutral cap is set
       where a *white* ring stops getting brighter and starts getting hard. */
    ctx.lineWidth = 0.85 + near * 0.7;
    ctx.strokeStyle = `rgba(${rgb},${Math.min(alpha * 1.95, tint ? 0.5 : 0.29).toFixed(3)})`;
    nodes(ctx, pts, 2.6 + near * 2.3);
  });
}

export function initTraces(canvas: HTMLCanvasElement, opts: Options): () => void {
  /* What was last drawn, in device pixels. A ResizeObserver fires on the
     observation itself and again for changes the canvas cannot show, and
     redrawing the field is not free — so nothing happens unless the buffer
     that would be produced is actually a different size. */
  let painted = "";

  const draw = () => {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    /* Capped at 2: past that the buffer quadruples for a surface made of
       hairlines nobody is going to inspect at 3x. */
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const dw = Math.round(box.width * dpr);
    const dh = Math.round(box.height * dpr);
    const key = `${dw}x${dh}`;
    if (key === painted) return;
    painted = key;

    canvas.width = dw;
    canvas.height = dh;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (opts.flip) {
      /* Laid out from the bottom edge up, so the closing field is anchored to
         the end of the document the way the sheet it replaces was. */
      ctx.transform(1, 0, 0, -1, 0, box.height);
    }
    paint(ctx, box.width, box.height, opts);
  };

  draw();

  const ro = new ResizeObserver(draw);
  ro.observe(canvas);
  /* Zooming changes devicePixelRatio without changing the CSS box, which the
     observer never sees. */
  window.addEventListener("resize", draw);

  return () => {
    ro.disconnect();
    window.removeEventListener("resize", draw);
  };
}
