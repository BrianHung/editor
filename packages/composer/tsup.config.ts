import { defineConfig } from "tsup";

export default defineConfig([
  { entry: ["src/index.ts"], format: ["esm"], dts: true, sourcemap: true },
  {
    entry: { "react/index": "src/react/index.ts" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    external: ["react", "@editor-components/composer", "@editor-components/react", "@handlewithcare/react-prosemirror"],
    // Hooks and parts for React, which are client components.
    banner: { js: '"use client";' },
  },
]);
