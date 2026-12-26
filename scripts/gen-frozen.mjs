// Writes the frozen surface in docs/api-freeze.md, every published entry and the names it exports,
// from the packages' API snapshots (test/__snapshots__/api.d.ts.snap), so the list is the API and not
// a description of it:
//
//   node scripts/gen-frozen.mjs          write it
//   node scripts/gen-frozen.mjs --check  fail when it is out of date (`npm run check`)
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const doc = join(root, "docs/api-freeze.md");
const START = "<!-- frozen-surface: written by scripts/gen-frozen.mjs from the API snapshots -->";
const END = "<!-- /frozen-surface -->";

/** Each entry of a snapshot (`// ./entry`) and the names its `export { … }` lists, types marked. */
function entriesOf(snapshot) {
  const entries = [];
  let current = null;
  for (const line of snapshot.split("\n")) {
    const entry = /^\/\/ (\.(?:\/[\w./-]+)?)$/.exec(line)?.[1];
    if (entry) entries.push((current = { entry, values: [], types: [] }));
    const names = /^export \{ (.*) \};$/.exec(line)?.[1];
    if (!names || !current) continue;
    for (const name of names.split(", ")) {
      const type = name.startsWith("type ");
      (type ? current.types : current.values).push(type ? name.slice(5) : name);
    }
  }
  return entries;
}

function surface() {
  const rows = [];
  let values = 0;
  let types = 0;
  for (const dir of readdirSync(join(root, "packages")).sort()) {
    const manifest = join(root, "packages", dir, "package.json");
    const snapshot = join(root, "packages", dir, "test/__snapshots__/api.d.ts.snap");
    if (!existsSync(manifest) || !existsSync(snapshot)) continue;
    const { name, private: hidden } = JSON.parse(readFileSync(manifest, "utf8"));
    if (hidden) continue;
    for (const entry of entriesOf(readFileSync(snapshot, "utf8"))) {
      values += entry.values.length;
      types += entry.types.length;
      const path = entry.entry === "." ? name : `${name}${entry.entry.slice(1)}`;
      const names = [...entry.values.map((n) => `\`${n}\``), ...entry.types.map((n) => `\`${n}\` (type)`)];
      rows.push(`| \`${path}\` | ${names.join(", ")} |`);
    }
  }
  return [START, "", `${rows.length} entries: ${values} values and ${types} types.`, "", "| Entry | Names |", "|---|---|", ...rows, "", END].join("\n");
}

const text = readFileSync(doc, "utf8");
const from = text.indexOf(START);
const to = text.indexOf(END);
if (from < 0 || to < 0) {
  console.error(`docs/api-freeze.md has no ${START} … ${END} section.`);
  process.exit(1);
}
const next = text.slice(0, from) + surface() + text.slice(to + END.length);
if (process.argv.includes("--check")) {
  if (next !== text) {
    console.error("docs/api-freeze.md's frozen surface is out of date with the API snapshots: run node scripts/gen-frozen.mjs.");
    process.exit(1);
  }
  console.log("docs/api-freeze.md's frozen surface is the API snapshots'.");
} else {
  writeFileSync(doc, next);
  console.log(`wrote ${doc}`);
}
