// Fails when a published package has no API snapshot: a `test/api.test.ts` that calls `testApi` from
// `@editor-components/test-utils/api`, which snapshots every entry point the package exports. And
// when a snapshot has an exported function returning a bare `Extension` or one with `string` names
// (docs/api-conventions.md, "Extensions"): a union holding it loses its schema's node and mark names.
// And when an options interface has more than three boolean fields: a behaviour that adds to a
// feature is an extension beside it (docs/api-conventions.md, "Options and names"). And when a string
// value an option takes is camelCase rather than kebab-case (the same section). And when an entry's
// API names a product (Notion, Slack…): behaviour and formats are named, never the app that has
// them (the same section). And when a facet's `name` isn't its binding, or is plural though one input
// isn't a record keyed by name (docs/naming.md, R12). And when a doc comment in a package's source
// cites another editor or an app (CodeMirror, Notion…): it says what the code does instead. And when
// a facet's `combine` keeps its first input without saying the highest wins on purpose. And when a
// `catch` drops its error without saying why, or a `try` wraps a view lookup that has an `OrNull`.
// And when another package's API names one of core's tools for writing a facet (`Facet.ComputeContext`)
// rather than a contract (`Command.Named`), or a type built of another (`Pick`, `Partial`) but a
// component's props. And when a `filterTransaction`, or a facet's input that judges a transaction,
// changes the transaction it judges, when a facet rewrites one, and when a view's dispatch is
// replaced, and when a view dispatches as it updates. Those, and the `combine` check, read the type checker (scripts/checked-rules.ts), so
// an alias, a helper in another file or a method of an `EditorView` is what it is; the rest read the
// syntax tree (scripts/rules.ts). test/checks.test.ts holds each to the violations it must fail.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { keptInputs, packagesProgram, transactionChanges, updateDispatches } from "./checked-rules.ts";
import { booleanBundles, borrowedHelpers, camelCaseValues, citedProducts, facetNameProblems, productNames, publicInternals, silentCatches } from "./rules.ts";

const root = fileURLToPath(new URL("../packages/", import.meta.url));
// What an exported function returns, right after its parameters: an `Extension` with a `string`
// name, which has lost its names. A bare `Extension` adds none.
const WIDE_EXTENSION = /^\s*declare (?:function|const)\b.*(?:=>|\)\s*:)\s*(?:[\w$]+\.)?Extension<[^>]*\bstring\b/;

const MAX_BOOLEANS = 3;

const missing = [];
const wide = [];
const bundles = [];
const camel = [];
const products = [];
const facets = [];
const cited = [];
const silent = [];
const catches = [];
const borrowed = [];
const filters = [];
const compensating = [];
const internals = [];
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
  for (const { entry, line, name } of productNames(lines.join("\n"))) products.push(`${dir}/test/__snapshots__/api.d.ts.snap:${line} (${entry}): ${name}`);
  if (dir !== "core") for (const { line, name } of borrowedHelpers(lines.join("\n"))) borrowed.push(`${dir}/test/__snapshots__/api.d.ts.snap:${line}: ${name}`);
}

const sources = execFileSync("git", ["ls-files", "--", "*/src/*"], { cwd: root, encoding: "utf8" })
  .split("\n")
  .filter((f) => /\.tsx?$/.test(f));
const texts = sources.map((file) => ({ file: `packages/${file}`, text: readFileSync(join(root, file), "utf8") }));
const program = packagesProgram(join(root, ".."), { rootNames: sources.map((file) => join(root, file)) });
for (const { file, text } of texts) {
  const path = join(root, "..", file);
  for (const { line, code } of facetNameProblems(file, text)) facets.push(`${file}:${line}: ${code}`);
  if (!file.startsWith("packages/test-utils/")) for (const { line, name } of citedProducts(file, text)) cited.push(`${file}:${line}: ${name}`);
  for (const { line, code } of keptInputs(program, path)) silent.push(`${file}:${line}: ${code}`);
  for (const { line, code } of silentCatches(file, text)) catches.push(`${file}:${line}: ${code}`);
  for (const { line, code } of transactionChanges(program, path)) filters.push(`${file}:${line}: ${code}`);
  for (const { line, code } of updateDispatches(program, path)) compensating.push(`${file}:${line}: ${code}`);
  for (const { line, code } of publicInternals(file, text)) internals.push(`${file}:${line}: ${code}`);
}

if (missing.length) console.error(`Packages without test/api.test.ts calling testApi(import.meta.dirname):\n  ${missing.join("\n  ")}`);
if (wide.length)
  console.error(
    `Functions returning an Extension without its node and mark names; give the return type its names (a bare \`Extension\` adds none):\n  ${wide.join("\n  ")}`,
  );
if (bundles.length)
  console.error(
    `Options with more than ${MAX_BOOLEANS} boolean fields; make each behaviour an extension beside the feature, or a list of named ones:\n  ${bundles.join("\n  ")}`,
  );
if (camel.length) console.error(`String values in camelCase; write them in kebab-case, as data-* attributes take them:\n  ${camel.join("\n  ")}`);
if (products.length)
  console.error(`Product names in an entry's API; name the behaviour, or the format (\`./clipboard/block-json\`):\n  ${products.join("\n  ")}`);
if (facets.length) console.error(`Facets named for something other than one input (docs/naming.md, R12):\n  ${facets.join("\n  ")}`);
if (cited.length)
  console.error(`Doc comments citing another editor or app; say what the code does (comparisons go in docs/naming.md):\n  ${cited.join("\n  ")}`);
if (silent.length)
  console.error(
    `Facets that take their first input and drop the rest silently; use Facet.combineConfig, which throws on a conflict, or say in a comment above that the highest "wins":\n  ${silent.join("\n  ")}`,
  );
if (catches.length)
  console.error(`Errors dropped without a reason; say in a comment why the fallback is right, or use a lookup that answers null:\n  ${catches.join("\n  ")}`);
if (filters.length)
  console.error(
    `Transaction judges that change the transaction they judge, facets that rewrite one, and views whose dispatch is replaced; answer only, and make the change a correction or an appended transaction:\n  ${filters.join("\n  ")}`,
  );
if (compensating.length) console.error(`Views that dispatch as they update, answering a change every listener already heard:\n  ${compensating.join("\n  ")}`);
if (internals.length)
  console.error(
    `prosemirror-view's private parts exported in public; core/src/view-internals.ts is exported only in index.ts's @internal block:\n  ${internals.join("\n  ")}`,
  );
if (borrowed.length)
  console.error(
    `Types in another package's API that say how they were built (core's facet-writing tools, or Pick, Omit, Partial and Required of anything but a component's props); name the shape the signature means (core's contracts: scripts/rules.ts's CONTRACTS):\n  ${borrowed.join("\n  ")}`,
  );
if (
  filters.length ||
  compensating.length ||
  internals.length ||
  borrowed.length ||
  missing.length ||
  wide.length ||
  bundles.length ||
  camel.length ||
  products.length ||
  facets.length ||
  cited.length ||
  silent.length ||
  catches.length
)
  process.exit(1);
console.log(
  "Every published package snapshots its API, names its extensions' nodes and marks, has no bundle of boolean options, writes its string values in kebab-case, names no product, names each facet for one input, and cites no other editor in a doc comment.",
);
