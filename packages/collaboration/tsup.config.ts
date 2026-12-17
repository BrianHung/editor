import { defineConfig } from "tsup";

// Each binding is its own entry, so an app imports only the one it uses; the bindings are peers.
const external = [/^@automerge\//, /^loro-/, /^y-/, "yjs", "@editor-components/collaboration"];

export default defineConfig([
  {
    entry: { index: "src/index.ts", internal: "src/internal.ts", yjs: "src/yjs.ts", loro: "src/loro.ts", automerge: "src/automerge.ts" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    external,
  },
  {
    entry: { "react/index": "src/react/index.ts" },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    external: ["react", "@editor-components/react", "@editor-components/collaboration", "#internal"],
    banner: { js: '"use client";' },
  },
]);
