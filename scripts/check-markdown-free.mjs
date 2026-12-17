// Fails when a feature's entry loads the Markdown parser. A feature carries its Markdown rules
// (`heading.markdown`), which are data and writers over `@editor-components/markdown/rules`; only
// `markdown()`'s entry, `@editor-components/markdown`, may bring in markdown-it and
// prosemirror-markdown. Each entry is bundled with its dependencies, from the sources, and its inputs
// are searched for either. The `/react` entries are left out (they build on a root entry this
// checks), as is `@editor-components/markdown` itself. With --sizes, prints each bundle's size.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const SOURCE = "@editor-components/source";
const PARSER = /node_modules\/(markdown-it|prosemirror-markdown)\//;
const root = fileURLToPath(new URL("../packages/", import.meta.url));

const entries = [];
for (const dir of readdirSync(root)) {
  const file = join(root, dir, "package.json");
  if (!existsSync(file)) continue;
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  if (manifest.private) continue;
  for (const [subpath, target] of Object.entries(manifest.exports ?? {})) {
    if (typeof target !== "object" || !target[SOURCE] || /(^|\/)react$/.test(subpath)) continue;
    if (manifest.name === "@editor-components/markdown" && subpath === ".") continue;
    entries.push(manifest.name + subpath.slice(1));
  }
}

const results = await Promise.all(
  entries.map(async (entry) => {
    const { metafile } = await build({
      stdin: { contents: `export * from "${entry}";`, resolveDir: root, loader: "js" },
      bundle: true,
      write: false,
      minify: true,
      metafile: true,
      format: "esm",
      platform: "browser",
      conditions: [SOURCE],
      loader: { ".css": "empty" },
      logLevel: "silent",
    });
    const bytes = Object.values(metafile.outputs).reduce((sum, output) => sum + output.bytes, 0);
    return { entry, bytes, parser: Object.keys(metafile.inputs).filter((input) => PARSER.test(input)) };
  }),
);

if (process.argv.includes("--sizes")) for (const { entry, bytes } of results) console.log(`${(bytes / 1024).toFixed(1).padStart(8)} kB  ${entry}`);
const failures = results.filter((r) => r.parser.length);
for (const { entry, parser } of failures) console.error(`${entry} loads the Markdown parser: ${parser[0]}`);
if (failures.length) process.exit(1);
console.log(`check-markdown-free: ${results.length} entries load no Markdown parser.`);
