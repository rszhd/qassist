// @ts-check
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://qassist.run",
  build: {
    /* `.html` on every emitted path, the same choice the manual makes with
       VitePress's `cleanUrls: false` and for the same reason: the box serves
       this out of stock nginx, and a default server block resolves
       `/thing.html` with no `try_files` rule. Astro's default would emit
       `thing/index.html`, which works only because nginx guesses — and stops
       working the first time a path collides with a directory. */
    format: "file",
  },
});
