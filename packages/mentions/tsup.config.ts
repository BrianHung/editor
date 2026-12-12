import { defineConfig } from "tsup";

export default defineConfig([
  // The root entry and `#internal` in one build, so what both use is one shared chunk.
  { entry: ["src/index.ts", "src/internal.ts"], format: ["esm"], dts: true, sourcemap: true, splitting: true },
  // Dates, their picker and their words, over the root entry by its name, so @ mentions alone don't load them.
  { entry: { "dates/index": "src/dates/index.ts" }, format: ["esm"], dts: true, sourcemap: true, external: ["@editor-components/mentions"] },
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
