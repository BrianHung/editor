// Counts each published package's runtime exports (values, not types), per entry and per package,
// so the size of the public surface is a number a change can be measured against.
//
//   node scripts/count-exports.mjs                 a table per package, and the total
//   node scripts/count-exports.mjs --entries       one line per entry as well
//   node scripts/count-exports.mjs --unused        also list the exports nothing outside their own
//                                                  package uses (apps, docs, other packages, READMEs)
//   node scripts/count-exports.mjs core react      only these packages
//   node scripts/count-exports.mjs --json          the counts as JSON
//
// Two numbers per package:
// - names: the distinct names its entries export. Extensions' per-feature entries (`/bold`) and its
//   root can export the same name; it counts once.
// - entry exports: the sum over entries, so a name exported from two entries counts twice. This is
//   the number that falls when a second way in to the same thing is removed.
// It reads the source entries (the `@editor-components/source` condition), so it needs no build.
// Names marked `@internal` (an export statement or a declaration in the entry) aren't counted: the
// published types leave them out (`stripInternal`), as the rubric treats them.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import ts from "typescript";

const SOURCE = "@editor-components/source";
const repo = fileURLToPath(new URL("..", import.meta.url));
const packagesDir = join(repo, "packages");

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const only = args.filter((a) => !a.startsWith("--"));

/** The package's entries that resolve to code: `[subpath, source file]`. */
function entriesOf(dir, manifest) {
  const entries = [];
  for (const [subpath, target] of Object.entries(manifest.exports ?? {})) {
    if (target === null || typeof target !== "object") continue;
    const source = target[SOURCE];
    if (typeof source !== "string" || !/\.[cm]?[jt]sx?$/.test(source)) continue;
    entries.push([subpath, join(dir, source)]);
  }
  return entries;
}

/** The runtime names an entry exports, as esbuild sees them once types are gone. */
async function exportsOf(file) {
  const result = await build({
    entryPoints: [file],
    bundle: true,
    write: false,
    metafile: true,
    format: "esm",
    platform: "neutral",
    logLevel: "silent",
    outdir: "/out",
    jsx: "automatic",
    // Everything that isn't a relative path stays outside the bundle: the count is this entry's own.
    plugins: [
      {
        name: "external",
        setup(b) {
          b.onResolve({ filter: /^[^./]/ }, (r) => ({ path: r.path, external: true }));
          b.onResolve({ filter: /\.css$/ }, (r) => ({ path: r.path, external: true }));
        },
      },
    ],
  });
  const output = Object.values(result.metafile.outputs).find((o) => o.entryPoint);
  const internal = internalNames(file);
  return [...output.exports].filter((name) => !internal.has(name)).sort();
}

/** The names an entry marks `@internal`: in an export statement's doc comment, or a declaration's. */
function internalNames(file) {
  const text = readFileSync(file, "utf8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const marked = (node) =>
    ts.getJSDocTags(node).some((tag) => tag.tagName.text === "internal") || /@internal\b/.test(text.slice(node.getFullStart(), node.getStart()));
  const names = new Set();
  for (const statement of source.statements) {
    if (!marked(statement)) continue;
    if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause))
      for (const element of statement.exportClause.elements) names.add(element.name.text);
    else if (ts.isVariableStatement(statement)) for (const d of statement.declarationList.declarations) ts.isIdentifier(d.name) && names.add(d.name.text);
    else if (statement.name && ts.isIdentifier(statement.name)) names.add(statement.name.text);
  }
  return names;
}

/** Files outside `skip` whose text may name an export. */
function* sourceFiles(dir, skip) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (path === skip) continue;
    const stat = statSync(path);
    if (stat.isDirectory()) {
      if (path === join(repo, "apps/demo/public")) continue;
      yield* sourceFiles(path, skip);
    } else if (/\.(m?[jt]sx?|md|mdx|css)$/.test(name)) yield path;
  }
}

const packages = [];
for (const name of readdirSync(packagesDir).sort()) {
  const dir = join(packagesDir, name);
  const file = join(dir, "package.json");
  if (!existsSync(file)) continue;
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  if (manifest.private) continue;
  if (only.length && !only.includes(name)) continue;
  const entries = [];
  for (const [subpath, source] of entriesOf(dir, manifest)) {
    entries.push({ subpath, names: await exportsOf(source) });
  }
  const names = [...new Set(entries.flatMap((e) => e.names))].sort();
  packages.push({ name, dir, entries, names });
}

if (flags.has("--unused")) {
  const texts = new Map();
  for (const pkg of packages) {
    const others = [];
    for (const file of sourceFiles(repo, pkg.dir)) {
      if (file.startsWith(join(repo, "scripts"))) continue;
      others.push(readFileSync(file, "utf8"));
    }
    texts.set(pkg.name, others.join("\n"));
  }
  for (const pkg of packages) {
    const text = texts.get(pkg.name);
    pkg.unused = pkg.names.filter((n) => !new RegExp(`\\b${n.replace(/\$/g, "\\$")}\\b`).test(text));
  }
}

for (const p of packages) p.entryExports = p.entries.reduce((sum, e) => sum + e.names.length, 0);
const total = packages.reduce((sum, p) => sum + p.names.length, 0);
const entryTotal = packages.reduce((sum, p) => sum + p.entryExports, 0);

if (flags.has("--json")) {
  console.log(
    JSON.stringify(
      {
        total,
        entryTotal,
        packages: Object.fromEntries(
          packages.map((p) => [
            p.name,
            {
              exports: p.names.length,
              entryExports: p.entryExports,
              entries: Object.fromEntries(p.entries.map((e) => [e.subpath, e.names])),
              ...(p.unused ? { unused: p.unused } : {}),
            },
          ]),
        ),
      },
      null,
      2,
    ),
  );
} else {
  const width = Math.max(...packages.map((p) => p.name.length), 16);
  console.log(`${"package".padEnd(width)}  names  entry exports`);
  for (const p of packages) {
    console.log(`${p.name.padEnd(width)}  ${String(p.names.length).padStart(5)}  ${String(p.entryExports).padStart(13)}`);
    if (flags.has("--entries")) {
      for (const e of p.entries) console.log(`  ${e.subpath.padEnd(width - 2)}  ${String(e.names.length).padStart(5)}`);
    }
    if (p.unused?.length) console.log(`  unused outside ${p.name} (${p.unused.length}): ${p.unused.join(", ")}`);
  }
  console.log(`${"total".padEnd(width)}  ${String(total).padStart(5)}  ${String(entryTotal).padStart(13)}`);
  if (packages.some((p) => p.unused)) {
    console.log(`unused outside their package: ${packages.reduce((s, p) => s + p.unused.length, 0)}`);
  }
}
