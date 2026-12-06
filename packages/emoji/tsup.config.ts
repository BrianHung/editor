import { defineConfig } from "tsup";

export default defineConfig([
  { entry: ["src/index.ts"], format: ["esm"], dts: true, sourcemap: true, clean: true },
  {
    entry: { "react/index": "src/react/index.ts" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    // The root entry stays one module, so the editor and the React parts share its plugin key.
    external: ["react", "emoji-components", "@editor-components/react", "@editor-components/emoji", "@editor-components/autocomplete"],
    // The menu, the picker and the editor are client components.
    banner: { js: '"use client";' },
  },
]);
