import { defineConfig } from "tsup";

export default defineConfig([
  // The root entry and `#internal` in one build, so what both use (a plugin key) is one shared chunk.
  { entry: ["src/index.ts", "src/internal.ts"], format: ["esm"], dts: true, sourcemap: true, splitting: true },
  {
    entry: { "react/index": "src/react/index.ts" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    external: ["react", "@editor-components/react", "@editor-components/media", "@editor-components/embed", "@handlewithcare/react-prosemirror", "#internal"],
    // The view and hooks are client components.
    banner: { js: '"use client";' },
  },
]);
