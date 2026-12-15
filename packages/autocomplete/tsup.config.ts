import { defineConfig } from "tsup";

export default defineConfig([
  // The root entry and `#internal` in one build, so what both use (the plugin key) is one shared chunk.
  { entry: ["src/index.ts", "src/internal.ts"], format: ["esm"], dts: true, sourcemap: true, splitting: true },
  {
    entry: { "react/index": "src/react/index.ts" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    // The root entry stays one module, so the plugin and the React parts share its plugin key.
    external: ["react", "@editor-components/react", "@editor-components/autocomplete", "#internal"],
    // The views and the editor are client components.
    banner: { js: '"use client";' },
  },
]);
