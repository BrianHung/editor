import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  dts: true,
  sourcemap: true,
  clean: true,
  external: ["react"],
  // Every export is a client component or hook, so a React Server Component can import them.
  banner: { js: '"use client";' },
});
