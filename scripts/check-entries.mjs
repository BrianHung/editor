// Fails when a published entry isn't one of a package's features. An entry (`./bold`, `./yjs`) is
// named for what it exports: a value whose name starts with the entry's own, camelCased (`./block-json`
// has `blockJSON`, `./dates` has `dateMentions`, `./block-types` has `blockType`). An entry of another
// kind is one of `ENTRY_KINDS` (scripts/rules.ts), each with its reason. And an entry with nothing
// public (every export `@internal`) always fails: a path once published is API, and a helper's place
// is the internal exports of the package that owns it (core's `@internal` block).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { entryProblems } from "./rules.ts";

const root = fileURLToPath(new URL("../packages/", import.meta.url));

const problems = [];
for (const dir of readdirSync(root)) {
  const file = join(root, dir, "package.json");
  if (!existsSync(file)) continue;
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  if (manifest.private) continue;
  const snapshot = join(root, dir, "test/__snapshots__/api.d.ts.snap");
  problems.push(...entryProblems(manifest, existsSync(snapshot) ? readFileSync(snapshot, "utf8") : null));
}

if (problems.length) {
  console.error(`Entries that aren't a feature:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log("Every published entry is a feature, named for what it exports, or a kind with a reason.");
