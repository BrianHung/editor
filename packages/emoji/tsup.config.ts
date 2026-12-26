import { defineConfig } from "tsup";

export default defineConfig([
  // The root entry and `#internal` in one build, so what both use (the sources it made) is one shared chunk.
  { entry: ["src/index.ts", "src/internal.ts"], format: ["esm"], dts: true, sourcemap: true, splitting: true },
  {
    entry: { "react/index": "src/react/index.ts" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    // The root entry stays one module, so the editor and the React parts share its plugin key.
    external: ["react", "emoji-components", "@editor-components/react", "@editor-components/emoji", "@editor-components/autocomplete", "#internal"],
    // The menu, the picker and the editor are client components.
    banner: { js: '"use client";' },
  },
]);
