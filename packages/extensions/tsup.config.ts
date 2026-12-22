import { execSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { defineConfig } from "tsup";

// One entry per feature, so importing `/bold` never pulls in tables.
const features = readdirSync("src", { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name !== "utils")
  .map((d) => d.name);
// A feature's reader of one editor's format is an entry beside it (`clipboard/block-json`), so the
// feature never loads it.
const formats = features.flatMap((f) =>
  readdirSync(`src/${f}`, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(`src/${f}/${d.name}/index.ts`))
    .map((d) => `${f}/${d.name}`),
);
// No root entry: each feature is imported from its own, and only from there.
const entries = [...features, ...formats].map((f) => `${f}/index`);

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
