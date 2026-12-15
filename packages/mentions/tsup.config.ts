import { defineConfig } from "tsup";

export default defineConfig([
  // The root entry, `#internal` and dates in one build, so what two of them use (the date picker's
  // plugin key) is one shared chunk. Dates, their picker and their words import the root entry by its
  // name, and the root entry never imports them, so @ mentions alone don't load them.
  {
    entry: { index: "src/index.ts", internal: "src/internal.ts", "dates/index": "src/dates/index.ts" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    splitting: true,
    external: ["@editor-components/mentions"],
  },
  {
    entry: { "react/index": "src/react/index.ts" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    external: ["react", "@editor-components/react", "@editor-components/mentions", "@editor-components/mentions/dates", "#internal"],
    // The views and the editor are client components.
    banner: { js: '"use client";' },
  },
  // Markdown rules, over the root entry by its name.
  { entry: { "markdown/index": "src/markdown/index.ts" }, format: ["esm"], dts: true, sourcemap: true, external: ["@editor-components/mentions", "#internal"] },
]);
