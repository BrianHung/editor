// Fails where the registry, the demo or the docs import what a published package doesn't publish: a
// path that isn't in its `exports`, a package that is private, or a name the entry marks `@internal`.
// Inside the repository every import resolves to a package's sources, where the internal names are
// there to find, so the type-checks pass on what an installed app can't import; only the install
// check, at release, caught one (`isDOMElement`, in the comment box). This reads what each entry
// publishes from its sources: its exports, less those whose declaration (or the `export` that names
// them) is marked `@internal`, as `stripInternal` leaves them out of the published types.
//
// The importers: every module under apps/demo (the registry and the demo's pages), the docs site's
// sources, and the ```ts and ```tsx samples of its pages, docs/ and the packages' READMEs.
//
//   node scripts/check-public-imports.mjs          fail on an import of what isn't published
//   node scripts/check-public-imports.mjs --list   also print each entry's public names
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { publicPackages, root, SOURCE_CONDITION } from "./manifest.mjs";

const SCOPE = "@editor-components/";
const files = (...patterns) =>
  execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", ...patterns], { cwd: root, encoding: "utf8" })
    .split("\n")
    .filter(Boolean);

/** Each published package by name: its dir, and its entries' sources by subpath (`.`, `./bold`). */
const packages = new Map(
  publicPackages().map(({ dir, manifest }) => [
    manifest.name,
    {
      entries: new Map(
        Object.entries(manifest.exports ?? {}).flatMap(([subpath, target]) => {
          const source = typeof target === "object" && target !== null ? target[SOURCE_CONDITION] : undefined;
          return [[subpath, typeof source === "string" && /\.tsx?$/.test(source) ? join(dir, source) : null]];
        }),
      ),
    },
  ]),
);
const privatePackages = new Set(
  files("packages/*/package.json")
    .map((file) => JSON.parse(readFileSync(join(root, file), "utf8")))
    .filter((manifest) => manifest.private)
    .map((manifest) => manifest.name),
);

/** Whether a declaration or an export specifier says `@internal`, as `stripInternal` reads it. */
const marked = (node) =>
  ts.getJSDocTags(node).some((tag) => tag.tagName.text === "internal") ||
  (ts.isExportSpecifier(node) && ts.getJSDocTags(node.parent.parent).some((tag) => tag.tagName.text === "internal"));

// One program over every entry's source, resolving the packages to their sources as the repo does.
const sources = [...packages.values()].flatMap(({ entries }) => [...entries.values()].filter(Boolean));
const program = ts.createProgram(sources, {
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  customConditions: [SOURCE_CONDITION],
  jsx: ts.JsxEmit.ReactJSX,
  target: ts.ScriptTarget.ES2022,
  skipLibCheck: true,
  noEmit: true,
});
const checker = program.getTypeChecker();

/** An entry's public names: its exports, less those marked `@internal` where they are declared or re-exported. */
const publicNames = new Map();
function namesOf(source) {
  if (publicNames.has(source)) return publicNames.get(source);
  const file = program.getSourceFile(source);
  const module = file && checker.getSymbolAtLocation(file);
  const names = new Set();
  for (const symbol of module ? checker.getExportsOfModule(module) : []) {
    // Each step from the name the entry exports to the declaration: any of them may carry the mark.
    const steps = [symbol];
    for (let at = symbol; at.flags & ts.SymbolFlags.Alias; ) {
      const next = checker.getImmediateAliasedSymbol(at);
      if (!next || steps.includes(next)) break;
      steps.push((at = next));
    }
    if (!steps.some((step) => step.declarations?.some(marked))) names.add(symbol.name);
  }
  publicNames.set(source, names);
  return names;
}

/** Every `@editor-components/*` import in `code`: its specifier, the names it brings in, and its line. */
function importsOf(name, code) {
  const source = ts.createSourceFile(name, code, ts.ScriptTarget.Latest, true, name.endsWith(".ts") ? ts.ScriptKind.TS : ts.ScriptKind.TSX);
  const found = [];
  const visit = (node) => {
    const spec =
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)
        ? node.moduleSpecifier.text
        : ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteral(node.arguments[0] ?? node)
          ? node.arguments[0].text
          : null;
    if (spec?.startsWith(SCOPE)) {
      const names = [];
      const bindings = ts.isImportDeclaration(node) ? node.importClause?.namedBindings : ts.isExportDeclaration(node) ? node.exportClause : undefined;
      if (bindings && (ts.isNamedImports(bindings) || ts.isNamedExports(bindings)))
        for (const element of bindings.elements) names.push((element.propertyName ?? element.name).text);
      found.push({ spec, names, line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1 });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** Each ```ts or ```tsx sample in a page: its code, and the line it starts on. */
function* samplesOf(text) {
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const open = /^(\s*)(`{3,})(ts|tsx)\b/.exec(lines[i] ?? "");
    if (!open) continue;
    const [, indent = "", fence = ""] = open;
    let end = i + 1;
    while (end < lines.length && !(lines[end] ?? "").startsWith(`${indent}${fence}`)) end++;
    yield {
      code: lines
        .slice(i + 1, end)
        .map((line) => line.slice(indent.length))
        .join("\n"),
      line: i + 1,
    };
    i = end;
  }
}

/** What's wrong with importing `names` from `spec`, or null. */
function problem(spec, names) {
  const [scope, base, ...rest] = spec.split("/");
  const name = `${scope}/${base}`;
  const subpath = rest.length ? `./${rest.join("/")}` : ".";
  if (privatePackages.has(name)) return `${name} is private: an app can't install it`;
  const pkg = packages.get(name);
  if (!pkg) return `no package ${name}`;
  if (!pkg.entries.has(subpath)) return `${name} publishes no "${subpath}" (its exports: ${[...pkg.entries.keys()].join(", ")})`;
  const source = pkg.entries.get(subpath);
  if (!source) return null;
  const internal = names.filter((n) => !namesOf(source).has(n));
  return internal.length ? `${internal.join(", ")} ${internal.length > 1 ? "aren't" : "isn't"} published by ${spec} (internal, or not exported)` : null;
}

const problems = [];
let count = 0;
const check = (where, imports) => {
  for (const { spec, names, line } of imports) {
    count++;
    const found = problem(spec, names);
    if (found) problems.push(`${where}:${line}: ${found}`);
  }
};
for (const file of files("apps/demo/*.ts", "apps/demo/*.tsx", "apps/demo/**/*.ts", "apps/demo/**/*.tsx", "apps/site/src/**/*.ts", "apps/site/src/**/*.tsx"))
  check(file, importsOf(file, readFileSync(join(root, file), "utf8")));
for (const file of files("apps/site/content/**/*.mdx", "docs/**/*.md", "packages/*/README.md", "README.md"))
  for (const { code, line } of samplesOf(readFileSync(join(root, file), "utf8")))
    check(
      file,
      importsOf(`${file}.tsx`, code).map((found) => ({ ...found, line: line + found.line })),
    );

if (process.argv.includes("--list"))
  for (const [name, { entries }] of packages)
    for (const [subpath, source] of entries) if (source) console.log(`${name}${subpath.slice(1)}: ${[...namesOf(source)].sort().join(", ")}`);
if (problems.length) {
  console.error(`Imports of what the packages don't publish:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`The registry, the demo and the docs import only what the packages publish: ${count} imports.`);
