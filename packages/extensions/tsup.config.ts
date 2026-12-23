import { execSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { defineConfig } from "tsup";

// One entry per feature, so importing `/bold` never pulls in tables: each export of the manifest's,
// by its source (`./src/bold/index.ts` is `bold/index`). Other folders (`blocks`, `list`, `utils`)
// hold the modules the entries share, bundled into the entries that import them.
const manifest = JSON.parse(readFileSync("package.json", "utf8")) as { exports: Record<string, string | Record<string, string>> };
const entries = Object.values(manifest.exports).flatMap((target) => {
  const source = typeof target === "object" ? target["@editor-components/source"] : undefined;
  return source ? [source.replace(/^\.\/src\//, "").replace(/\.ts$/, "")] : [];
});

// Declarations come from tsc first, then are bundled per entry from those `.d.ts` files. Bundling
// them straight from the sources needs about 5 GB for this many entries, more than Node's default
// heap; this way it needs a few hundred MB, and the output is the same. Other packages' types come
// from their built `dist`, as they will for someone who installs this one.
const types = ".types";
rmSync("dist", { recursive: true, force: true });
rmSync(types, { recursive: true, force: true });
execSync("tsc -p tsconfig.types.json", { stdio: "inherit" });

export default defineConfig([
  {
    entry: Object.fromEntries(entries.map((name) => [name, `src/${name}.ts`])),
    format: ["esm"],
    sourcemap: true,
    splitting: true,
    // Its own features, which its clipboard imports by name, are bundled from their sources, as
    // the rest of the entry is: other packages stay external.
    esbuildOptions(options) {
      options.conditions = ["@editor-components/source"];
    },
  },
  {
    entry: Object.fromEntries(entries.map((name) => [name, `${types}/${name}.d.ts`])),
    format: ["esm"],
    // Its features' imports of each other resolve to their declarations, not their sources.
    dts: { only: true, compilerOptions: { paths: { "@editor-components/extensions/*": [`./${types}/*/index.d.ts`] } } },
  },
]);
