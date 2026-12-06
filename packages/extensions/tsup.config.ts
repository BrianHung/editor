import { readdirSync } from "node:fs";
import { defineConfig } from "tsup";

// One entry per feature, so importing `/bold` never pulls in tables.
const features = readdirSync("src", { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name !== "utils")
  .map((d) => d.name);

export default defineConfig({
  entry: { index: "src/index.ts", ...Object.fromEntries(features.map((f) => [`${f}/index`, `src/${f}/index.ts`])) },
  format: ["esm"],
  dts: true,
  sourcemap: true,
  clean: true,
  splitting: true,
});
