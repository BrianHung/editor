import { defineConfig } from "tsup";

export default defineConfig([
  { entry: ["src/index.ts"], format: ["esm"], dts: true, sourcemap: true, clean: true },
  {
    entry: { "react/index": "src/react/index.ts" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    external: ["react", "@editor-components/react", "@editor-components/autocomplete"],
    // The views and the editor are client components.
    banner: { js: '"use client";' },
  },
]);
