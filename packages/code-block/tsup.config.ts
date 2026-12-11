import { defineConfig } from "tsup";

export default defineConfig([
  // The root entry and `#internal` in one build, so what both use (a plugin key) is one shared chunk.
  { entry: ["src/index.ts", "src/internal.ts"], format: ["esm"], dts: true, sourcemap: true, splitting: true },
  {
    entry: { "react/index": "src/react/index.ts" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    external: ["react", "@editor-components/react", "@editor-components/code-block", "#internal"],
    // The view and the menu are client components.
    banner: { js: '"use client";' },
  },
  // Markdown rules, over the root entry by its name.
  {
    entry: { "markdown/index": "src/markdown/index.ts" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    external: ["@editor-components/code-block", "#internal"],
  },
]);
