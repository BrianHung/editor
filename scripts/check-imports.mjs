// Fails where a package's modules import in a cycle, or where a helper imports a feature. Within a
// package, the modules form a graph without cycles, the way CodeMirror's and Wordgard's do: a
// module is read after those it imports, and a cycle is two concepts that are one, or a helper
// that belongs below both. Helpers (`src/utils/`) sit below the features: they import other
// helpers, other packages and libraries, never a feature of their own package. Across packages,
// scripts/check-deps.mjs holds the layers.
//
// A module's imports are its relative imports and its imports of its own package by name
// (`@editor-components/extensions/history`), which resolve to that entry's source. A cycle counts
// imports of values: modules that name each other's types only, as CodeMirror's state and
// transaction do, are evaluated in either order. A helper may not import a feature even for a type.
//
//   node scripts/check-imports.mjs          fail on a cycle or a helper importing a feature
//   node scripts/check-imports.mjs --graph  print each module's imports in its package
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repo = fileURLToPath(new URL("..", import.meta.url));
const SOURCE = "@editor-components/source";
const HELPERS = /(^|\/)utils\//;

function* sources(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* sources(path);
    else if (/\.tsx?$/.test(name) && !/\.d\.ts$/.test(name)) yield path;
  }
}

/** The file an import names, with TypeScript's extension and `index` lookup, or null when it is none of the package's. */
function resolveFile(base) {
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")])
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  return null;
}

/** Whether an import or re-export brings in only types, which a module's evaluation doesn't wait on. */
function typesOnly(statement) {
  if (ts.isImportDeclaration(statement)) {
    const clause = statement.importClause;
    if (!clause) return false;
    if (clause.isTypeOnly) return true;
    if (clause.name || !clause.namedBindings || !ts.isNamedImports(clause.namedBindings)) return false;
    return clause.namedBindings.elements.length > 0 && clause.namedBindings.elements.every((e) => e.isTypeOnly);
  }
  if (statement.isTypeOnly) return true;
  const clause = statement.exportClause;
  return !!clause && ts.isNamedExports(clause) && clause.elements.length > 0 && clause.elements.every((e) => e.isTypeOnly);
}

/** Every module specifier a source imports or re-exports, and whether it brings in only types. */
function specifiers(file) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, false);
  const found = [];
  for (const statement of source.statements)
    if ((ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)) && statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier))
      found.push({ spec: statement.moduleSpecifier.text, types: typesOnly(statement) });
  return found;
}

const problems = [];
const graph = process.argv.includes("--graph");

for (const dir of readdirSync(join(repo, "packages"))) {
  const root = join(repo, "packages", dir);
  const src = join(root, "src");
  if (!existsSync(join(root, "package.json")) || !existsSync(src)) continue;
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  /** The package's own entries by import name, to their source. */
  const entries = new Map();
  for (const [subpath, target] of Object.entries(manifest.exports ?? {})) {
    const file = typeof target === "string" ? target : target?.[SOURCE];
    if (typeof file === "string" && /\.tsx?$/.test(file)) entries.set(join(manifest.name, subpath), resolve(root, file));
  }
  for (const [name, target] of Object.entries(manifest.imports ?? {})) {
    const file = typeof target === "string" ? target : (target?.[SOURCE] ?? target?.default);
    if (typeof file === "string" && /\.tsx?$/.test(file)) entries.set(name, resolve(root, file));
  }

  // Every import, for the helpers' rule; the ones that bring in values, for cycles.
  const imports = new Map();
  const edges = new Map();
  for (const file of sources(src)) {
    const all = new Set();
    const values = new Set();
    for (const { spec, types } of specifiers(file)) {
      const target = spec.startsWith(".") ? resolveFile(resolve(dirname(file), spec)) : (entries.get(spec) ?? null);
      if (!target) continue;
      if (target === file) problems.push(`${relative(repo, file)} imports itself`);
      all.add(target);
      if (!types) values.add(target);
    }
    imports.set(file, all);
    edges.set(file, values);
  }

  for (const [file, to] of imports) {
    const name = relative(src, file);
    if (graph) console.log(`${dir}/${name} → ${[...to].map((t) => relative(src, t)).join(", ") || "∅"}`);
    if (!HELPERS.test(name)) continue;
    for (const target of to)
      if (!HELPERS.test(relative(src, target)))
        problems.push(`${relative(repo, file)} is a helper and imports the feature ${relative(repo, target)}: move what both need into utils/`);
  }

  // Tarjan's strongly connected components: each of more than one module is a cycle.
  let index = 0;
  const stack = [];
  const meta = new Map();
  const connect = (file) => {
    const m = { index, low: index, on: true };
    index++;
    meta.set(file, m);
    stack.push(file);
    for (const next of edges.get(file) ?? []) {
      if (!edges.has(next)) continue;
      const n = meta.get(next);
      if (!n) {
        connect(next);
        m.low = Math.min(m.low, meta.get(next).low);
      } else if (n.on) m.low = Math.min(m.low, n.index);
    }
    if (m.low !== m.index) return;
    const component = [];
    let top;
    do {
      top = stack.pop();
      meta.get(top).on = false;
      component.push(top);
    } while (top !== file);
    if (component.length > 1)
      problems.push(
        `${dir}: these modules import each other in a cycle: ${component
          .map((f) => relative(src, f))
          .sort()
          .join(", ")}`,
      );
  };
  for (const file of edges.keys()) if (!meta.has(file)) connect(file);
}

if (problems.length) {
  console.error(`Imports out of order (scripts/check-imports.mjs):\n${problems.map((p) => `  ${p}`).join("\n")}`);
  process.exit(1);
}
