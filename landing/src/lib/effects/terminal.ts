/* ── The quickstart runs too ──────────────────────────────────────────────
   Same argument as the hero: the page claims two commands is the whole
   install, so it should cost the reader two commands' worth of watching
   rather than a screenshot of someone else's terminal. Once, on arrival — a
   terminal that loops forever is a billboard. */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function initTerminal(term: HTMLElement): () => void {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};

  const lines = [...term.querySelectorAll<HTMLElement>(".term-body > *")];
  let disposed = false;

  async function run() {
    for (const line of lines) {
      if (disposed) return;
      if (!line.hasAttribute("data-type")) {
        /* output: printed, not typed, with the pause the command earns */
        line.classList.add("in");
        await sleep(line.classList.contains("ok") ? 420 : 260);
        continue;
      }
      const cmd = line.querySelector<HTMLElement>(".cmd")!;
      const text = cmd.textContent ?? "";
      cmd.textContent = "";
      const caret = document.createElement("span");
      caret.className = "tcaret on";
      line.append(caret);
      line.classList.add("in");
      await sleep(260);
      for (let i = 1; i <= text.length; i++) {
        if (disposed) return;
        cmd.textContent = text.slice(0, i);
        await sleep(18 * (0.55 + Math.random()));
      }
      await sleep(340);
      caret.remove();
    }
  }

  term.classList.add("armed");
  let ran = false;
  const observer = new IntersectionObserver(
    ([e], obs) => {
      if (!e.isIntersecting || ran) return;
      ran = true;
      obs.disconnect();
      run();
    },
    { threshold: 0.4 },
  );
  observer.observe(term);

  return () => {
    disposed = true;
    observer.disconnect();
  };
}
