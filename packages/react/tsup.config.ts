import { defineConfig } from "tsup";

export default defineConfig({
  entry: { index: "src/index.ts", utils: "src/utils.ts" },
  format: ["esm"],
  dts: true,
  sourcemap: true,
  external: ["react"],
  // Every export is a client component or hook, so a React Server Component can import them.
  banner: { js: '"use client";' },
});
