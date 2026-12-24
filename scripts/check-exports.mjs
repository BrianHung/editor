// Fails when a package's exports, or its package-private `#internal` imports, name a file its build
// didn't write. tsup builds a package's configs in parallel, so a stray `clean` in one of them can
// delete another's output; this catches that, and any other missing entry, before a package can be
// published without it. It also fails when a package's `src/styles.css` isn't exported as
// `./styles.css`, or a CSS export isn't layered as scripts/css.mjs says, or a built declaration file
// still has an `@internal` one (`stripInternal`, in tsconfig.base.json, should have left it out), or
// imports a name from another package's entry that the entry's published declarations don't have:
// the packages share core's `@internal` names, which a published signature must never name.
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

// The names each package entry's built declarations export, by its import path.
const declared = new Map();
for (const dir of readdirSync(root)) {
  const file = join(root, dir, "package.json");
  if (!existsSync(file)) continue;
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  for (const [subpath, target] of Object.entries(manifest.exports ?? {})) {
    const types = typeof target === "object" && target !== null ? target.types : undefined;
    if (typeof types !== "string" || !existsSync(join(root, dir, types))) continue;
    const text = readFileSync(join(root, dir, types), "utf8");
    const names = new Set();
    for (const [, list] of text.matchAll(/export\s*(?:type\s*)?\{([^}]*)\}/g))
      for (const name of list.split(","))
        names.add(
          name
            .trim()
            .replace(/^type\s+/, "")
            .split(/\s+as\s+/)
            .pop(),
        );
    for (const [, name] of text.matchAll(/export\s+(?:declare\s+)?(?:const|let|function|class|interface|type|namespace|enum)\s+([\w$]+)/g)) names.add(name);
    declared.set(join(manifest.name, subpath), names);
  }
}
for (const dir of readdirSync(root)) {
  const dist = join(root, dir, "dist");
  if (!existsSync(dist)) continue;
  for (const file of declarations(dist))
    for (const [, list, from] of readFileSync(file, "utf8").matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*['"](@editor-components\/[^'"]+)['"]/g)) {
      const names = declared.get(from);
      if (!names) continue;
      for (const name of list.split(",").map(
        (n) =>
          n
            .trim()
            .replace(/^type\s+/, "")
            .split(/\s+as\s+/)[0],
      ))
        if (name && !names.has(name)) missing.push(`${file.slice(root.length)} imports ${name} from ${from}, whose declarations don't export it`);
    }
}

// A README names only entries its packages export: a stylesheet or entry that went must leave the words too.
const manifests = new Map(
  readdirSync(root)
    .filter((dir) => existsSync(join(root, dir, "package.json")))
    .map((dir) => {
      const manifest = JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8"));
      return [manifest.name, manifest];
    }),
);
for (const dir of readdirSync(root)) {
  const readme = join(root, dir, "README.md");
  if (!existsSync(readme)) continue;
  for (const [, name, subpath] of readFileSync(readme, "utf8").matchAll(/(@editor-components\/[a-z-]+)\/([a-z][\w.-]*(?:\/[\w.-]+)*)/g)) {
    const manifest = manifests.get(name);
    if (manifest?.exports && !(`./${subpath}` in manifest.exports))
      missing.push(`packages/${dir}/README.md names ${name}/${subpath}, which ${name} doesn't export`);
  }
}

if (missing.length) {
  console.error(
    `Exports with no built file, CSS that isn't layered, @internal declarations, or imports of names an entry's types lack:\n  ${missing.join("\n  ")}`,
  );
  process.exit(1);
}
console.log(
  "Every export has its built file, every stylesheet is exported and layered, no declaration is @internal, and every declaration imports only what an entry declares.",
);
