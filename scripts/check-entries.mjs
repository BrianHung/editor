// Fails when a published entry isn't one of a package's features. An entry (`./bold`, `./yjs`) is
// named for what it exports: a value whose name starts with the entry's own, camelCased (`./block-json`
// has `blockJSON`, `./dates` has `dateMentions`, `./block-types` has `blockType`). An entry of another
// kind is one of `KINDS`, each with its reason. And an entry with nothing public (every export
// `@internal`) always fails: a path once published is API, and a helper's place is the internal
// exports of the package that owns it (core's `@internal` block).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../packages/", import.meta.url));

/** Entries that aren't a feature, by their last segment. */
const KINDS = {
  react: "a feature's React parts and hooks",
  binding: "core's API for code that binds a view to a state or a replica",
  serialize: "core's HTML and text writers",
  utils: "React helpers the parts share, apart from the editor's API",
  tokens: "the look's token table",
  "tokens.stylex": "the token table for StyleX",
  rules: "Markdown's rule types, for a feature's own rules",
  languages: "the grammars code highlighting loads",
  format: "the date formatting a date picker of an app's own needs",
};

const camel = (segment) => segment.replace(/-(\w)/g, (_, c) => c.toUpperCase()).toLowerCase();
const isAsset = (subpath) => subpath === "." || subpath.endsWith(".json") || subpath.endsWith(".css") || subpath.includes("*");

/** The values each entry of an API snapshot exports, by its `// ./subpath` line. */
function valuesByEntry(snapshot) {
  const out = new Map();
  for (const section of snapshot.split(/^(?=\/\/ \.)/m)) {
    const entry = /^\/\/ (\S+)/.exec(section)?.[1];
    if (!entry) continue;
    const names = [...section.matchAll(/^export \{([^}]*)\}/gm)].flatMap((m) =>
      m[1]
        .split(",")
        .map((part) => part.trim())
        .filter((part) => part && !part.startsWith("type "))
        .map((part) => part.split(/\s+as\s+/).pop()),
    );
    out.set(entry, names);
  }
  return out;
}

const problems = [];
for (const dir of readdirSync(root)) {
  const file = join(root, dir, "package.json");
  if (!existsSync(file)) continue;
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  if (manifest.private) continue;
  const snapshot = join(root, dir, "test/__snapshots__/api.d.ts.snap");
  const values = existsSync(snapshot) ? valuesByEntry(readFileSync(snapshot, "utf8")) : new Map();
  for (const subpath of Object.keys(manifest.exports ?? {})) {
    if (isAsset(subpath)) continue;
    const names = values.get(subpath);
    const at = `${manifest.name}${subpath.slice(1)}`;
    if (!names) {
      problems.push(`${at}: not in the API snapshot`);
      continue;
    }
    if (names.length === 0) {
      problems.push(`${at}: nothing public; move its helpers to the internal exports of the package that owns them`);
      continue;
    }
    const segment = subpath.split("/").pop();
    if (segment in KINDS) continue;
    const own = camel(segment);
    const stems = [own, own.replace(/s$/, "")];
    if (!names.some((name) => stems.some((stem) => name.toLowerCase().startsWith(stem))))
      problems.push(
        `${at}: exports no feature named for it (${names.slice(0, 4).join(", ")}…); name the entry for its feature, or add its kind to KINDS with a reason`,
      );
  }
}

if (problems.length) {
  console.error(`Entries that aren't a feature:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log("Every published entry is a feature, named for what it exports, or a kind with a reason.");
