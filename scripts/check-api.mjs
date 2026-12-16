// Fails when a published package has no API snapshot: a `test/api.test.ts` that calls `testApi` from
// `@editor-components/test-utils/api`, which snapshots every entry point the package exports. And
// when a snapshot has an exported function returning a bare `Extension` or one with `string` names
// (docs/api-conventions.md, "Extensions"): a union holding it loses its schema's node and mark names.
// And when an options interface has more than three boolean fields: a behaviour that adds to a
// feature is an extension beside it (docs/api-conventions.md, "Options and names"). And when a string
// value an option takes is camelCase rather than kebab-case (the same section).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { booleanBundles, camelCaseValues } from "./rules.ts";

const root = fileURLToPath(new URL("../packages/", import.meta.url));
// What an exported function returns, right after its parameters: `Extension` alone, or with a
// `string` name. A method (a compartment's `get`) may hold any extension.
const WIDE_EXTENSION = /^\s*declare (?:function|const)\b.*(?:=>|\)\s*:)\s*(?:[\w$]+\.)?Extension(?:(?!<)\b|<[^>]*\bstring\b)/;

const MAX_BOOLEANS = 3;

const missing = [];
const wide = [];
const bundles = [];
const camel = [];
for (const dir of readdirSync(root)) {
  const file = join(root, dir, "package.json");
  if (!existsSync(file) || JSON.parse(readFileSync(file, "utf8")).private) continue;
  const test = join(root, dir, "test/api.test.ts");
  if (!existsSync(test) || !/\btestApi\(import\.meta\.dirname\)/.test(readFileSync(test, "utf8"))) missing.push(dir);
  const snapshot = join(root, dir, "test/__snapshots__/api.d.ts.snap");
  if (!existsSync(snapshot)) continue;
  const lines = readFileSync(snapshot, "utf8").split("\n");
  lines.forEach((line, i) => {
    if (WIDE_EXTENSION.test(line)) wide.push(`${dir}/test/__snapshots__/api.d.ts.snap:${i + 1}: ${line.trim()}`);
  });
  for (const { name, line, booleans } of booleanBundles(lines.join("\n"), MAX_BOOLEANS))
    bundles.push(`${dir}/test/__snapshots__/api.d.ts.snap:${line}: ${name} has ${booleans}`);
  for (const { line, value } of camelCaseValues(lines.join("\n"))) camel.push(`${dir}/test/__snapshots__/api.d.ts.snap:${line}: "${value}"`);
}

if (missing.length) console.error(`Packages without test/api.test.ts calling testApi(import.meta.dirname):\n  ${missing.join("\n  ")}`);
if (wide.length)
  console.error(
    `Functions returning an Extension without its node and mark names; give the return type, \`Extension<never, never>\` for one that adds none:\n  ${wide.join("\n  ")}`,
  );
if (bundles.length)
  console.error(
    `Options with more than ${MAX_BOOLEANS} boolean fields; make each behaviour an extension beside the feature, or a list of named ones:\n  ${bundles.join("\n  ")}`,
  );
if (camel.length) console.error(`String values in camelCase; write them in kebab-case, as data-* attributes take them:\n  ${camel.join("\n  ")}`);
if (missing.length || wide.length || bundles.length || camel.length) process.exit(1);
console.log(
  "Every published package snapshots its API, names its extensions' nodes and marks, has no bundle of boolean options, and writes its string values in kebab-case.",
);
