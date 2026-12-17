// Fails when a package's exports, or its package-private `#internal` imports, name a file its build
// didn't write. tsup builds a package's configs in parallel, so a stray `clean` in one of them can
// delete another's output; this catches that, and any other missing entry, before a package can be
// published without it. It also fails when a package's `src/styles.css` isn't exported as
// `./styles.css`, or a CSS export isn't layered as scripts/css.mjs says, or a built declaration file
// still has an `@internal` one (`stripInternal`, in tsconfig.base.json, should have left it out).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { cssExports, lintStylesheet, stylesheets } from "./css.mjs";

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

// Each package's stylesheet is an entry, and every CSS entry (bar theme.css, Tailwind's `@theme`, and
// math's katex.css, KaTeX's own) is a stylesheet the CSS check knows.
const known = new Map(stylesheets().map((sheet) => [sheet.path, sheet]));
for (const dir of readdirSync(root)) {
  const file = join(root, dir, "package.json");
  if (!existsSync(file)) continue;
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  if (manifest.private) continue;
  const css = cssExports(manifest);
  if (existsSync(join(root, dir, "src/styles.css")) && manifest.exports?.["./styles.css"] !== "./src/styles.css")
    missing.push(`${manifest.name}: src/styles.css isn't exported as ./styles.css`);
  for (const [subpath, target] of css) {
    const path = join(root, dir, target);
    if (/(^|\/)(theme|katex)\.css$/.test(target) || !existsSync(path)) continue;
    const sheet = known.get(path);
    if (!sheet) missing.push(`${manifest.name}: ${subpath} is a stylesheet scripts/css.mjs doesn't list`);
    else for (const problem of lintStylesheet(readFileSync(path, "utf8"), sheet)) missing.push(`${manifest.name}: ${subpath} ${problem}`);
  }
}

const declarations = (dir) =>
  readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((f) => f.isFile() && f.name.endsWith(".d.ts"))
    .map((f) => join(f.parentPath, f.name));
for (const dir of readdirSync(root)) {
  const dist = join(root, dir, "dist");
  if (!existsSync(dist)) continue;
  for (const file of declarations(dist))
    if (readFileSync(file, "utf8").includes("@internal")) missing.push(`${file.slice(root.length)} declares something @internal`);
}

if (missing.length) {
  console.error(`Exports with no built file, CSS that isn't layered, or @internal declarations:\n  ${missing.join("\n  ")}`);
  process.exit(1);
}
console.log("Every export has its built file, every stylesheet is exported and layered, and no declaration is @internal.");
