import { defineConfig } from "tsup";

export default defineConfig([
  { entry: ["src/index.ts"], format: ["esm"], dts: true, sourcemap: true },
  {
    entry: { "react/index": "src/react/index.ts" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    external: ["react", "@editor-components/react", "@editor-components/code-block"],
    // The view and the menu are client components.
    banner: { js: '"use client";' },
  },
  // Markdown rules, over the root entry by its name.
  {
    entry: { "markdown/index": "src/markdown/index.ts" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    external: ["@editor-components/code-block"],
  },
]);
