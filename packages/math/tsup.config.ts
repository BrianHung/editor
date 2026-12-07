import { defineConfig } from "tsup";

export default defineConfig([
  { entry: ["src/index.ts"], format: ["esm"], dts: true, sourcemap: true, clean: true },
  {
    entry: { "react/index": "src/react/index.ts" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    external: ["react", "@editor-components/react", "@editor-components/math"],
    // The views and the editor are client components.
    banner: { js: '"use client";' },
  },
  // Markdown rules, over the root entry by its name.
  { entry: { "markdown/index": "src/markdown/index.ts" }, format: ["esm"], dts: true, sourcemap: true, external: ["@editor-components/math"] },
]);
