import { defineConfig } from "tsup";

export default defineConfig([
  { entry: ["src/index.ts"], external: ["mermaid"], format: ["esm"], dts: true, sourcemap: true, clean: true },
  {
    entry: { "react/index": "src/react/index.tsx" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    external: ["react", "mermaid", "@editor-components/react", "@editor-components/code-block", "@editor-components/mermaid"],
    // The preview is for client components.
    banner: { js: '"use client";' },
  },
]);
