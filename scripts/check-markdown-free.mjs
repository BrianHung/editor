// Fails when a feature's entry loads the Markdown parser. A feature carries its Markdown rules
// (`heading.markdown`), which are data and writers over `@editor-components/markdown/rules`; only
// `markdown()`'s entry, `@editor-components/markdown`, may bring in markdown-it and
// prosemirror-markdown. Each entry is bundled with its dependencies, from the sources, and its inputs
// are searched for either. The `/react` entries are left out (they build on a root entry this
// checks), as is `@editor-components/markdown` itself. With --sizes, prints each bundle's size.
//
// It also fails when a helper other packages import brings its feature along: a feature's members
// (`link.markdown = …`) are statements a bundler keeps, so a feature lives in a file of its own, and
// a helper bundled alone must take nothing from such a file.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const SOURCE = "@editor-components/source";
const MEMBER = /^[a-zA-Z]+\.(markdown|views) = /m;
/** Helpers other packages import without their feature: `[entry, name]`. */
const HELPERS = [
  ["@editor-components/extensions/link", "isSafeURL"],
  ["@editor-components/extensions/heading", "headingAttrsOf"],
  ["@editor-components/extensions/color", "resolveColor"],
  ["@editor-components/extensions/list", "continueOrLeaveList"],
  ["@editor-components/extensions/toggle-list", "isFolded"],
  ["@editor-components/code-block", "codeBlockAttrsOf"],
  ["@editor-components/mentions", "insertMention"],
];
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

const bundle = (contents) =>
  build({
    stdin: { contents, resolveDir: root, loader: "js" },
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

const results = await Promise.all(
  entries.map(async (entry) => {
    const { metafile } = await bundle(`export * from "${entry}";`);
    const bytes = Object.values(metafile.outputs).reduce((sum, output) => sum + output.bytes, 0);
    return { entry, bytes, parser: Object.keys(metafile.inputs).filter((input) => PARSER.test(input)) };
  }),
);

if (process.argv.includes("--sizes")) for (const { entry, bytes } of results) console.log(`${(bytes / 1024).toFixed(1).padStart(8)} kB  ${entry}`);
const failures = results.filter((r) => r.parser.length);
for (const { entry, parser } of failures) console.error(`${entry} loads the Markdown parser: ${parser[0]}`);

const pinned = await Promise.all(
  HELPERS.map(async ([entry, name]) => {
    const { metafile } = await bundle(`export { ${name} } from "${entry}";`);
    const [output] = Object.values(metafile.outputs);
    const kept = Object.entries(output.inputs).filter(([, input]) => input.bytesInOutput > 0);
    return { entry, name, features: kept.map(([file]) => file).filter((file) => MEMBER.test(readFileSync(join(root, "..", file), "utf8"))) };
  }),
);
const pinning = pinned.filter((p) => p.features.length);
for (const { entry, name, features } of pinning) console.error(`${name} from ${entry} brings a feature along: ${features[0]}`);

if (failures.length || pinning.length) process.exit(1);
console.log(`check-markdown-free: ${results.length} entries load no Markdown parser, and ${HELPERS.length} helpers come without their features.`);
