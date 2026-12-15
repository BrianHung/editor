// Fails when a published package has no API snapshot: a `test/api.test.ts` that calls `testApi` from
// `@editor-components/test-utils/api`, which snapshots every entry point the package exports.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../packages/", import.meta.url));
const missing = [];
for (const dir of readdirSync(root)) {
  const file = join(root, dir, "package.json");
  if (!existsSync(file) || JSON.parse(readFileSync(file, "utf8")).private) continue;
  const test = join(root, dir, "test/api.test.ts");
  if (!existsSync(test) || !/\btestApi\(import\.meta\.dirname\)/.test(readFileSync(test, "utf8"))) missing.push(dir);
}

if (missing.length) {
  console.error(`Packages without test/api.test.ts calling testApi(import.meta.dirname):\n  ${missing.join("\n  ")}`);
  process.exit(1);
}
console.log("Every published package snapshots its API.");
