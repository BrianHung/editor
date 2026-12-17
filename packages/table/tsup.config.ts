import { defineConfig } from "tsup";

export default defineConfig([
  // The root entry and `#internal` in one build, so what both use (the preview's plugin key) is one shared chunk.
  { entry: ["src/index.ts", "src/internal.ts"], format: ["esm"], dts: true, sourcemap: true, splitting: true },
  {
    entry: { "react/index": "src/react/index.ts" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    external: ["react", "react-dom", "@editor-components/react", "@editor-components/table", "#internal"],
    // The controls are client components.
    banner: { js: '"use client";' },
  },
]);
