// Fails when a package's exports, or its package-private `#internal` imports, name a file its build
// didn't write. tsup builds a package's configs in parallel, so a stray `clean` in one of them can
// delete another's output; this catches that, and any other missing entry, before a package can be
// published without it.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SOURCE = "@editor-components/source";
const root = fileURLToPath(new URL("../packages/", import.meta.url));

function targets(value) {
  if (typeof value === "string") return [value];
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, entry]) => (key === SOURCE ? [] : targets(entry)));
}

const missing = [];
for (const dir of readdirSync(root)) {
  const file = join(root, dir, "package.json");
  if (!existsSync(file)) continue;
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  if (manifest.private || !manifest.exports) continue;
  for (const target of [...targets(manifest.exports), ...targets(manifest.imports)]) {
    if (target.includes("*")) continue;
    if (!existsSync(join(root, dir, target))) missing.push(`${manifest.name}: ${target}`);
  }
}

if (missing.length) {
  console.error(`Exports with no built file:\n  ${missing.join("\n  ")}`);
  process.exit(1);
}
console.log("Every export has its built file.");
