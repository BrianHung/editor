import { defineConfig } from "tsup";

export default defineConfig({
  entry: { "react/index": "src/react/index.ts" },
  format: ["esm"],
  dts: true,
  sourcemap: true,
  clean: true,
  external: ["react", "@editor-components/react"],
  // Hooks and parts for React, which are client components.
  banner: { js: '"use client";' },
});
