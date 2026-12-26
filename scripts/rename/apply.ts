// The rename pass (docs/naming.md, rubric C5): renames every name in scripts/rename/map.json across
// the TypeScript sources, then the docs, then formats what it changed. It finds references by symbol,
// not by text, so a local `blockTypes` or a `history` from prosemirror-history is left alone, and it
// renames a local that a new name would shadow. What it can't do by itself it prints, and leaves.
// Running it twice changes nothing the second time. See README.md beside it.
//
//   node scripts/rename/apply.ts           rename, then print what is left
//   node scripts/rename/apply.ts --check   print what it would do; write nothing
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

type Entry = {
  kind: "rename" | "facetOf" | "define" | "member" | "remove" | "split" | "facetsMember";
  old: string;
  new: string;
  facet?: string;
  class?: string;
  feature?: string;
  member?: string;
  into?: string | string[];
  note?: string;
};
type MapFile = { entries: Entry[]; methods: { type: string; old: string; new: string }[] };

const check = process.argv.includes("--check");
const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const map: MapFile = JSON.parse(readFileSync(join(root, "scripts/rename/map.json"), "utf8"));
const byOld = new Map(map.entries.map((e) => [e.old, e]));
const rel = (file: string) => relative(root, file);

// ---------------------------------------------------------------------------------------------
// Files and programs

const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
const isSource = (f: string) => /\.(ts|tsx|mts)$/.test(f) && !f.endsWith(".d.ts") && !/(^|\/)(node_modules|dist)\//.test(f) && !f.startsWith("scripts/rename/");
const sources = new Set(tracked.filter(isSource).map((f) => join(root, f)));
// Docs: the READMEs, docs/ and the site's pages. Not naming.md and rubric.md, which quote the old
// names on purpose, nor changelogs and changesets, which record what shipped.
const docs = tracked.filter(
  (f) =>
    /\.(md|mdx)$/.test(f) &&
    !/(^|\/)(CHANGELOG\.md|node_modules\/)/.test(f) &&
    !f.startsWith(".changeset/") &&
    !f.startsWith("scripts/rename/") &&
    !["docs/naming.md", "docs/rubric.md"].includes(f) &&
    (/(^|\/)README\.md$/.test(f) || f.startsWith("docs/") || f.startsWith("apps/site/content/") || /^[A-Z]+\.md$/.test(f)),
);

// Other text that names the API: CSS comments, the registry's descriptions, the checks' allowlists. Not
// test fixtures (documents), generated registry files (apps/demo/public/r: rebuild them) or the lockfile.
const others = tracked.filter(
  (f) =>
    /\.(css|json|mjs|js|yml|yaml|html)$/.test(f) &&
    !/(^|\/)(fixtures|node_modules|dist|__snapshots__)\//.test(f) &&
    !f.startsWith("apps/demo/public/r/") &&
    !f.startsWith("scripts/rename/") &&
    !/(^|\/)package-lock\.json$/.test(f),
);

/** One program per distinct set of compiler options, each over the sources its tsconfigs include. */
function programs(): ts.Program[] {
  const configs = tracked.filter((f) => /(^|\/)tsconfig\.json$/.test(f) && f !== "tsconfig.base.json").map((f) => join(root, f));
  const groups = new Map<string, { options: ts.CompilerOptions; files: Set<string> }>();
  const host: ts.ParseConfigFileHost = { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} };
  const covered = new Set<string>();
  for (const config of configs) {
    const parsed = ts.getParsedCommandLineOfConfigFile(config, { noEmit: true }, host);
    if (!parsed) continue;
    const { configFilePath: _c, pathsBasePath: _p, plugins: _plugins, incremental: _i, ...options } = parsed.options;
    const key = JSON.stringify(options);
    const group = groups.get(key) ?? { options, files: new Set() };
    groups.set(key, group);
    for (const f of parsed.fileNames) if (sources.has(f)) group.files.add(f), covered.add(f);
  }
  const rest = [...sources].filter((f) => !covered.has(f));
  const base = ts.getParsedCommandLineOfConfigFile(join(root, "tsconfig.base.json"), {}, host);
  if (rest.length && base) groups.set("rest", { options: { ...base.options, allowImportingTsExtensions: true }, files: new Set(rest) });
  return [...groups.values()].filter((g) => g.files.size).map((g) => ts.createProgram([...g.files], g.options));
}

// ---------------------------------------------------------------------------------------------
// Reading the code

const hasExport = (node: ts.Node) => ts.canHaveModifiers(node) && !!ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);

/** A declaration's name, when it is exported at the top level of a source in the repo. */
function exportedName(decl: ts.Declaration): string | undefined {
  const file = decl.getSourceFile().fileName;
  if (!sources.has(file)) return undefined;
  if ((ts.isFunctionDeclaration(decl) || ts.isClassDeclaration(decl) || ts.isInterfaceDeclaration(decl)) && ts.isSourceFile(decl.parent))
    return hasExport(decl) ? decl.name?.text : undefined;
  if (ts.isVariableDeclaration(decl) && ts.isIdentifier(decl.name) && ts.isVariableStatement(decl.parent.parent) && ts.isSourceFile(decl.parent.parent.parent))
    return hasExport(decl.parent.parent) ? decl.name.text : undefined;
  return undefined;
}

function resolve(checker: ts.TypeChecker, id: ts.Identifier): ts.Symbol | undefined {
  const parent = id.parent;
  let symbol: ts.Symbol | undefined;
  if (ts.isExportSpecifier(parent) && (parent.propertyName ?? parent.name) === id) symbol = checker.getExportSpecifierLocalTargetSymbol(parent);
  else if (ts.isShorthandPropertyAssignment(parent)) symbol = checker.getShorthandAssignmentValueSymbol(parent);
  else symbol = checker.getSymbolAtLocation(id);
  for (let i = 0; symbol && symbol.flags & ts.SymbolFlags.Alias && i < 20; i++) {
    const next = checker.getAliasedSymbol(symbol);
    if (next === symbol) break;
    symbol = next;
  }
  return symbol;
}

/** The map entry an identifier refers to: it resolves to the repo's top-level export of that name. */
function entryAt(checker: ts.TypeChecker, id: ts.Identifier): Entry | undefined {
  const entry = byOld.get(id.text);
  if (!entry) return undefined;
  const decl = resolve(checker, id)?.declarations?.[0];
  return decl && exportedName(decl) === id.text ? entry : undefined;
}

/** Whether an identifier is a property's name rather than a binding or a reference to one. */
function isPropertyName(id: ts.Identifier): boolean {
  const p = id.parent;
  return (
    (ts.isPropertyAccessExpression(p) && p.name === id) ||
    (ts.isQualifiedName(p) && p.right === id) ||
    ((ts.isPropertyAssignment(p) ||
      ts.isPropertyDeclaration(p) ||
      ts.isPropertySignature(p) ||
      ts.isMethodDeclaration(p) ||
      ts.isMethodSignature(p) ||
      ts.isGetAccessor(p) ||
      ts.isSetAccessor(p) ||
      ts.isEnumMember(p)) &&
      p.name === id) ||
    (ts.isBindingElement(p) && p.propertyName === id) ||
    (ts.isImportSpecifier(p) && p.propertyName === id) ||
    (ts.isExportSpecifier(p) && p.name === id && !!p.propertyName) ||
    ts.isJsxAttribute(p) ||
    (ts.isLabeledStatement(p) && p.label === id)
  );
}

function walk(node: ts.Node, visit: (node: ts.Node) => void) {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
}

const lineOf = (node: ts.Node) => `${rel(node.getSourceFile().fileName)}:${node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
const snippet = (node: ts.Node) => node.getText().replace(/\s+/g, " ").slice(0, 100);

// ---------------------------------------------------------------------------------------------
// Edits

type Edit = { start: number; end: number; text: string };
const edits = new Map<string, Map<string, Edit>>();
function edit(file: string, start: number, end: number, text: string) {
  const forFile = edits.get(file) ?? new Map<string, Edit>();
  edits.set(file, forFile);
  forFile.set(`${start}:${end}`, { start, end, text });
}

/** What happens to each element of an import or export list, written as one edit of the list. */
type ListPlan = { node: ts.NamedImports | ts.NamedExports; elements: (string | null)[]; adds: string[] };
const lists = new Map<ts.Node, ListPlan>();
function planOf(node: ts.NamedImports | ts.NamedExports): ListPlan {
  let plan = lists.get(node);
  if (!plan) {
    plan = { node, elements: node.elements.map((e) => e.getText()), adds: [] };
    lists.set(node, plan);
  }
  return plan;
}
const specifierText = (s: ts.ImportSpecifier | ts.ExportSpecifier, name: string) =>
  `${s.isTypeOnly ? "type " : ""}${s.propertyName ? `${name} as ${s.name.text}` : name}`;
function removeSpecifier(s: ts.ImportSpecifier | ts.ExportSpecifier) {
  const plan = planOf(s.parent as ts.NamedImports | ts.NamedExports);
  plan.elements[(s.parent.elements as ts.NodeArray<ts.Node>).indexOf(s)] = null;
}
/** Import `name` as a value where `s` imported the old name, unless the list has it: then drop `s`. */
function replaceSpecifier(s: ts.ImportSpecifier, name: string) {
  const plan = planOf(s.parent);
  const index = s.parent.elements.indexOf(s);
  const has = s.parent.elements.findIndex((e, i) => i !== index && plan.elements[i] !== null && e.name.text === name && !e.propertyName);
  if (has === -1 && !plan.adds.includes(name)) {
    plan.elements[index] = name;
  } else {
    plan.elements[index] = null;
    const other = s.parent.elements[has];
    // `type Facet` beside `defineFacet` becomes the value `Facet`.
    if (other?.isTypeOnly && !s.isTypeOnly) plan.elements[has] = name;
  }
}
function finishLists() {
  for (const plan of lists.values()) {
    const kept = [...new Set(plan.elements.filter((e): e is string => e !== null))];
    const file = plan.node.getSourceFile().fileName;
    const decl = plan.node.parent.kind === ts.SyntaxKind.ImportClause ? plan.node.parent.parent : plan.node.parent;
    if (!kept.length && ts.isImportClause(plan.node.parent) && !plan.node.parent.name) edit(file, decl.getFullStart(), decl.getEnd(), "");
    else if (!kept.length && ts.isExportDeclaration(decl)) edit(file, decl.getFullStart(), decl.getEnd(), "");
    else edit(file, plan.node.getStart(), plan.node.getEnd(), `{ ${kept.join(", ")} }`);
  }
}

// ---------------------------------------------------------------------------------------------
// The report

const report = {
  applied: new Map<string, number>(),
  skipped: new Map<string, string>(),
  clashes: [] as string[],
  locals: [] as string[],
  sites: [] as string[],
  methods: [] as string[],
  bundles: [] as string[],
  converted: [] as string[],
};
const site = (node: ts.Node, why: string) => report.sites.push(`${lineOf(node)}: ${why}: ${snippet(node)}`);
const count = (entry: Entry) => report.applied.set(entry.old, (report.applied.get(entry.old) ?? 0) + 1);

// ---------------------------------------------------------------------------------------------
// What can be done: an entry applies when what it renames to exists.

const all = programs();
const seen = new Set<string>();
/** Every top-level export in the repo, by name, with a checker that can read it. */
const exported = new Map<string, { decl: ts.Declaration; checker: ts.TypeChecker }[]>();
for (const program of all) {
  const checker = program.getTypeChecker();
  for (const sf of program.getSourceFiles()) {
    if (!sources.has(sf.fileName) || seen.has(sf.fileName)) continue;
    seen.add(sf.fileName);
    for (const statement of sf.statements) {
      const decls = ts.isVariableStatement(statement) ? statement.declarationList.declarations : [statement as ts.Declaration];
      for (const decl of decls) {
        const name = exportedName(decl);
        if (name) exported.set(name, [...(exported.get(name) ?? []), { decl, checker }]);
      }
    }
  }
}
/** The names an entry's targets are exported by now, or will be once this run renames them. */
const willExport = (name: string) => exported.has(name) || map.entries.some((e) => e.kind === "rename" && e.new === name && exported.has(e.old));

function memberExists(feature: string, member: string): boolean {
  const named = exported.get(feature) ?? exported.get(map.entries.find((e) => e.kind === "rename" && e.new === feature)?.old ?? "") ?? [];
  return named.some(({ decl, checker }) => {
    const name = ts.getNameOfDeclaration(decl);
    const symbol = name && checker.getSymbolAtLocation(name);
    return !!symbol && !!checker.getTypeOfSymbolAtLocation(symbol, decl).getProperty(member);
  });
}
function classDefines(cls: string): boolean {
  return (exported.get(cls) ?? []).some(({ decl, checker }) => {
    const name = ts.getNameOfDeclaration(decl);
    const symbol = name && checker.getSymbolAtLocation(name);
    return !!symbol && symbol.flags & ts.SymbolFlags.Value && !!checker.getTypeOfSymbolAtLocation(symbol, decl).getProperty("define");
  });
}
/** Whether a facet takes what the helper did: the helper's first parameter is assignable to the facet's `of`. */
function facetTakes(facet: string, helper: string): boolean | "missing" {
  const plural = map.entries.find((e) => e.kind === "rename" && e.new === facet && e.old !== helper && exported.has(e.old))?.old;
  const facets = exported.get(facet) ?? exported.get(plural ?? "") ?? [];
  if (!facets.length) return "missing";
  const helpers = exported.get(helper) ?? [];
  if (!helpers.length) return true;
  return facets.some(({ decl, checker }) => {
    const name = ts.getNameOfDeclaration(decl);
    const symbol = name && checker.getSymbolAtLocation(name);
    if (!symbol) return false;
    const of = checker.getTypeOfSymbolAtLocation(symbol, decl).getProperty("of");
    const ofSignature = of && checker.getTypeOfSymbolAtLocation(of, decl).getCallSignatures()[0];
    const input = ofSignature?.parameters[0] && checker.getTypeOfSymbolAtLocation(ofSignature.parameters[0], decl);
    return helpers.every(({ decl: h, checker: hc }) => {
      const hName = ts.getNameOfDeclaration(h);
      const hSymbol = hName && hc.getSymbolAtLocation(hName);
      const signature = hSymbol && hc.getTypeOfSymbolAtLocation(hSymbol, h).getCallSignatures()[0];
      const param = signature?.parameters[0] && hc.getTypeOfSymbolAtLocation(signature.parameters[0], h);
      // The two types come from two checkers when the helper and facet are in different programs: compare their text then.
      if (!input || !param) return false;
      if (hc === checker) return checker.isTypeAssignableTo(param, input);
      return hc.typeToString(param) === checker.typeToString(input);
    });
  });
}

/** The package a file belongs to: `packages/media`, `apps/demo`, `test`. */
const packageOf = (file: string) =>
  rel(file)
    .split("/")
    .slice(0, rel(file).startsWith("packages/") || rel(file).startsWith("apps/") ? 2 : 1)
    .join("/");

/** Imports of `old` whose module doesn't export `name` too (nor a plural this run renames to it). */
function importsLacking(old: string, name: string): string[] {
  const plural = map.entries.find((e) => e.kind === "rename" && e.new === name && e.old !== old)?.old;
  const lacking: string[] = [];
  const read = new Set<string>();
  for (const program of all) {
    const checker = program.getTypeChecker();
    for (const sf of program.getSourceFiles()) {
      if (!sources.has(sf.fileName) || read.has(sf.fileName)) continue;
      read.add(sf.fileName);
      for (const s of sf.statements) {
        const bindings = ts.isImportDeclaration(s) ? s.importClause?.namedBindings : undefined;
        if (!bindings || !ts.isNamedImports(bindings) || !bindings.elements.some((e) => (e.propertyName ?? e.name).text === old)) continue;
        const module = checker.getSymbolAtLocation((s as ts.ImportDeclaration).moduleSpecifier);
        const names = module ? checker.getExportsOfModule(module).map((m) => m.name) : [];
        if (!names.includes(name) && !(plural && names.includes(plural))) lacking.push(lineOf(s));
      }
    }
  }
  return lacking;
}

const applies = new Map<string, boolean>();
for (const e of map.entries) {
  let ok = false;
  let why = "";
  switch (e.kind) {
    case "rename": {
      ok = exported.has(e.old) || exported.has(e.new);
      why = "not found";
      // The new name already names another export. When that is a facet taking what the helper took, the helper is
      // its `of` (`defineUploadPresence` is `uploadPresence.of`); otherwise naming.md needs another name.
      const home = (exported.get(e.old) ?? []).map(({ decl }) => packageOf(decl.getSourceFile().fileName));
      const other = (exported.get(e.new) ?? []).filter(({ decl }) => home.includes(packageOf(decl.getSourceFile().fileName)));
      const lacking = other.length && facetTakes(e.new, e.old) === true ? importsLacking(e.old, e.new) : [];
      if (other.length && facetTakes(e.new, e.old) === true && lacking.length) {
        ok = false;
        why = `\`${e.new}\` is a facet the helper could be the \`of\` of, but ${lacking.length} imports can't reach it (${lacking[0]}): export it, or name the helper otherwise`;
      } else if (other.length && facetTakes(e.new, e.old) === true) {
        report.converted.push(`${e.old} → ${e.new}.of: \`${e.new}\` is already a facet (${rel(other[0]?.decl.getSourceFile().fileName ?? "")})`);
        Object.assign(e, { kind: "facetOf", facet: e.new, new: `${e.new}.of`, note: `${e.new} is already a facet: the helper is its \`of\`` });
      } else if (other.length) {
        ok = false;
        why = `\`${e.new}\` already names another export (${other.map(({ decl }) => lineOf(decl)).join(", ")}): naming.md needs another name`;
      }
      break;
    }
    case "facetOf": {
      const takes = facetTakes(e.facet as string, e.old);
      ok = takes === true;
      const lacking = ok ? importsLacking(e.old, e.facet as string) : [];
      if (lacking.length) {
        ok = false;
        why = `${lacking.length} imports of ${e.old} can't reach \`${e.facet}\` (${lacking[0]}): export it there`;
        break;
      }
      why =
        takes === "missing"
          ? `no exported facet \`${e.facet}\` yet`
          : `\`${e.facet}.of\` takes another input than ${e.old} did (one entry, not a record?): make them agree, then run again`;
      break;
    }
    case "define":
      ok = classDefines(e.class as string);
      why = `no exported value \`${e.class}\` with a static \`define\` yet`;
      if (ok) {
        const lacking = importsLacking(e.old, e.class as string);
        if (lacking.length) (ok = false), (why = `${lacking.length} imports of ${e.old} can't reach \`${e.class}\` (${lacking[0]})`);
      }
      break;
    case "member":
      ok = memberExists(e.feature as string, e.member as string);
      why = `\`${e.feature}\` has no \`${e.member}\` member yet`;
      break;
    case "remove":
      ok = !exported.has(e.old);
      why = e.into ? `still exported: fold it into \`${e.into}()\`, delete it, and run again` : "still exported: delete it, and run again";
      break;
    case "split":
      why = `folds into ${(e.into as string[]).map((f) => `\`${f}()\``).join(", ")}: by hand`;
      break;
    case "facetsMember":
      ok = exported.has("facets") && willExport(e.new);
      why = exported.has("facets") ? `no exported facet \`${e.new}\` beside \`facets\`` : "no `facets` object (already gone)";
      break;
  }
  applies.set(e.old, ok);
  if (!ok && (exported.has(e.old) || e.kind === "facetsMember" || e.kind === "remove")) report.skipped.set(e.old, why);
}
// A `remove` whose export is gone and no reference is left has nothing to report.
for (const e of map.entries) if (e.kind === "facetsMember" && !exported.has("facets")) report.skipped.delete(e.old);

// ---------------------------------------------------------------------------------------------
// The pass over the sources

const visited = new Set<string>();
/** Per file, the names this run introduces, and the identifiers it rewrites (so clash checks skip them). */
const introduced = new Map<string, Map<string, { symbols: Set<ts.Symbol | undefined>; at: number[] }>>();
const rewritten = new Set<ts.Node>();
function introduce(file: string, name: string, symbol: ts.Symbol | undefined, at: number) {
  const names = introduced.get(file) ?? new Map();
  introduced.set(file, names);
  const intro = names.get(name) ?? { symbols: new Set(), at: [] };
  intro.symbols.add(symbol);
  intro.at.push(at);
  names.set(name, intro);
}

const methods = map.methods[0];
const helpersFullyRewritten = new Map<string, boolean>();

function visitIdentifier(checker: ts.TypeChecker, file: string, id: ts.Identifier) {
  const entry = byOld.get(id.text);
  if (!entry || entry.kind === "facetsMember") return;
  const p = id.parent;
  // A namespace import's member (`ns.defineBold`) is the export; any other property is something else that shares the name.
  const member = (ts.isPropertyAccessExpression(p) && p.name === id) || (ts.isQualifiedName(p) && p.right === id);
  if (isPropertyName(id) && !member && !(ts.isImportSpecifier(p) && p.propertyName === id) && !(ts.isExportSpecifier(p) && p.propertyName === id)) return;
  if (!entryAt(checker, id)) {
    // A `remove` whose export is gone: its imports and calls go too.
    if (entry.kind === "remove" && applies.get(entry.old) && !checker.getSymbolAtLocation(id)?.declarations?.length) removeUse(file, id, entry);
    return;
  }
  if (!applies.get(entry.old)) return;
  const symbol = resolve(checker, id);
  if (member) {
    if (entry.kind === "remove" || entry.kind === "split") return;
    edit(file, id.getStart(), id.getEnd(), written(entry)?.call ?? entry.new);
    rewritten.add(id);
    return count(entry);
  }
  switch (entry.kind) {
    case "rename":
      return renameAt(file, id, entry.new, symbol, entry);
    case "facetOf":
    case "define":
    case "member": {
      const binding = entry.kind === "facetOf" ? (entry.facet as string) : entry.kind === "define" ? (entry.class as string) : (entry.feature as string);
      const spelled = entry.kind === "facetOf" ? `${binding}.of` : entry.kind === "define" ? `${binding}.define` : `${binding}.${entry.member}`;
      if (ts.isImportSpecifier(p)) {
        if (p.propertyName) return (site(p, `aliased import of ${entry.old}: import \`${binding}\` instead`), helpersFullyRewritten.set(entry.old, false));
        const module = checker.getSymbolAtLocation(p.parent.parent.parent.moduleSpecifier);
        const exports = module ? checker.getExportsOfModule(module).map((s) => s.name) : [];
        const plural = map.entries.find((e) => e.kind === "rename" && e.new === binding && e.old !== entry.old)?.old;
        if (!exports.includes(binding) && !(plural && exports.includes(plural)) && !fileBinds(p.getSourceFile(), binding, id)) {
          helpersFullyRewritten.set(entry.old, false);
          return site(p.parent.parent.parent, `\`${binding}\` isn't exported where ${entry.old} came from; import it`);
        }
        if (!fileBinds(p.getSourceFile(), binding, id)) {
          replaceSpecifier(p, binding);
          introduce(file, binding, undefined, 0);
        } else removeSpecifier(p);
        return count(entry);
      }
      if (ts.isExportSpecifier(p)) {
        // A re-export of a helper that goes: the target is exported on its own.
        if (entry.kind === "member" || helperGoes(entry)) return (removeSpecifier(p), count(entry));
        return;
      }
      if (isDeclarationName(id)) {
        if (entry.kind !== "member" && helperGoes(entry)) deleteDeclaration(file, id);
        return;
      }
      if (!fileBinds(id.getSourceFile(), binding, id) && !importsReplaced(id.getSourceFile(), entry)) {
        helpersFullyRewritten.set(entry.old, false);
        return site(id, `\`${binding}\` isn't in scope; import it, then run again`);
      }
      if (!ts.isCallExpression(p) || p.expression !== id) site(id, `${entry.old} used as a value, now \`${spelled}\`; check \`this\``);
      edit(file, id.getStart(), id.getEnd(), spelled);
      rewritten.add(id);
      introduce(file, binding, undefined, id.getStart());
      return count(entry);
    }
    case "remove":
    case "split":
      return;
  }
}

/** Whether the file already binds `name` at its top level (an import or a declaration), other than at `except`. */
function fileBinds(sf: ts.SourceFile, name: string, except?: ts.Node): boolean {
  for (const s of sf.statements) {
    if (ts.isImportDeclaration(s) && s.importClause) {
      const c = s.importClause;
      if (c.name?.text === name) return true;
      if (c.namedBindings && ts.isNamespaceImport(c.namedBindings) && c.namedBindings.name.text === name) return true;
      if (
        c.namedBindings &&
        ts.isNamedImports(c.namedBindings) &&
        c.namedBindings.elements.some((e) => e.name.text === name && e.name !== except && !e.isTypeOnly && !c.isTypeOnly)
      )
        return true;
    }
    if ((ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s)) && s.name?.text === name) return true;
    if (ts.isVariableStatement(s) && s.declarationList.declarations.some((d) => ts.isIdentifier(d.name) && d.name.text === name)) return true;
  }
  return false;
}
/** Whether this run rewrites an import of the entry's old name in the file, which binds its target. */
function importsReplaced(sf: ts.SourceFile, entry: Entry): boolean {
  return sf.statements.some(
    (s) =>
      ts.isImportDeclaration(s) &&
      !!s.importClause?.namedBindings &&
      ts.isNamedImports(s.importClause.namedBindings) &&
      s.importClause.namedBindings.elements.some((e) => e.name.text === entry.old && !e.propertyName),
  );
}
function isDeclarationName(id: ts.Identifier): boolean {
  const p = id.parent;
  return (ts.isFunctionDeclaration(p) || ts.isVariableDeclaration(p) || ts.isClassDeclaration(p)) && p.name === id;
}
/** A `facetOf` or `define` helper goes once every reference to it is rewritten; that is known after the pass. */
const pendingDeletes: { file: string; id: ts.Identifier; entry: Entry }[] = [];
function helperGoes(entry: Entry): boolean {
  return entry.kind === "facetOf" || entry.kind === "define";
}
function deleteDeclaration(file: string, id: ts.Identifier) {
  pendingDeletes.push({ file, id, entry: byOld.get(id.text) as Entry });
}

function removeUse(file: string, id: ts.Identifier, entry: Entry) {
  const p = id.parent;
  if (ts.isImportSpecifier(p) || ts.isExportSpecifier(p)) return (removeSpecifier(p), count(entry));
  const call = ts.isCallExpression(p) && p.expression === id ? p : undefined;
  const holder = call?.parent;
  if (call && holder && (ts.isArrayLiteralExpression(holder) || (ts.isCallExpression(holder) && holder.arguments.includes(call)))) {
    const items = ts.isArrayLiteralExpression(holder) ? holder.elements : holder.arguments;
    const i = items.indexOf(call);
    const next = items[i + 1];
    const prev = items[i - 1];
    if (next) edit(file, call.getStart(), next.getStart(), "");
    else if (prev) edit(file, prev.getEnd(), call.getEnd(), "");
    else edit(file, call.getStart(), call.getEnd(), "");
    return count(entry);
  }
  site(id, `${entry.old} is gone${entry.into ? ` (\`${entry.into}()\` brings it)` : ""}; remove this by hand`);
}

function renameAt(file: string, id: ts.Identifier, to: string, symbol: ts.Symbol | undefined, entry: Entry) {
  const p = id.parent;
  if (ts.isImportSpecifier(p) || ts.isExportSpecifier(p)) {
    if (p.propertyName === id || !p.propertyName) {
      const plan = planOf(p.parent as ts.NamedImports | ts.NamedExports);
      const index = (p.parent.elements as ts.NodeArray<ts.Node>).indexOf(p);
      const dup = (p.parent.elements as ts.NodeArray<ts.ImportSpecifier | ts.ExportSpecifier>).some(
        (e, i) => i !== index && !e.propertyName && e.name.text === to && plan.elements[i] !== null,
      );
      if (dup) plan.elements[index] = null;
      else plan.elements[index] = specifierText(p, to);
    }
  } else if (ts.isShorthandPropertyAssignment(p)) {
    edit(file, id.getStart(), id.getEnd(), to);
    site(p, `shorthand property: its key ${entry.old} became ${to}`);
  } else edit(file, id.getStart(), id.getEnd(), to);
  rewritten.add(id);
  if (!ts.isExportSpecifier(p) || !p.propertyName) introduce(file, to, symbol, id.getStart());
  count(entry);
}

/** `facets.keymaps` to `keymap`, and a named command's `bind` to `keys`. */
function visitAccess(checker: ts.TypeChecker, file: string, node: ts.PropertyAccessExpression) {
  const name = node.name.text;
  if (ts.isIdentifier(node.expression) && node.expression.text === "facets") {
    const entry = byOld.get(`facets.${name}`);
    const decl = resolve(checker, node.expression)?.declarations?.[0];
    if (entry && applies.get(entry.old) && decl && exportedName(decl) === "facets") {
      if (!fileBinds(node.getSourceFile(), entry.new)) return site(node, `import \`${entry.new}\`, then run again`);
      edit(file, node.getStart(), node.getEnd(), entry.new);
      rewritten.add(node.name);
      count(entry);
    }
    return;
  }
  if (!methods || name !== methods.old) return;
  const type = checker.getTypeAtLocation(node.expression);
  if (!type.getProperty("keyHandler") || !type.getProperty("handlers")) return;
  // A named command: `.bind(keys)` becomes `.keys(keys)` when the type has `keys`, or will (the interface is renamed below).
  if (type.getProperty(methods.new) || interfaceRenames()) {
    edit(file, node.name.getStart(), node.name.getEnd(), methods.new);
    report.methods.push(`${lineOf(node)}: ${snippet(node.parent)}`);
  } else report.methods.push(`${lineOf(node)}: not renamed: ${snippet(node.parent)}`);
}

let renamesInterface: boolean | undefined;
/** Rename the `bind` member of the NamedCommand interface itself, and the implementation's property beside `keyHandler`. */
function interfaceRenames(): boolean {
  if (renamesInterface !== undefined) return renamesInterface;
  renamesInterface = false;
  if (!methods) return false;
  for (const { decl } of exported.get(methods.type) ?? []) {
    if (!ts.isInterfaceDeclaration(decl)) continue;
    const old = decl.members.find((m) => m.name && ts.isIdentifier(m.name) && m.name.text === methods.old);
    const has = decl.members.some((m) => m.name && ts.isIdentifier(m.name) && m.name.text === methods.new);
    if (!old?.name || has) continue;
    renamesInterface = true;
    const sf = decl.getSourceFile();
    edit(sf.fileName, old.name.getStart(), old.name.getEnd(), methods.new);
    report.methods.push(`${lineOf(old)}: the interface member`);
    // The object that implements it: the literal holding `keyHandler` and `bind` in the same file.
    walk(sf, (n) => {
      if (!ts.isObjectLiteralExpression(n)) return;
      const names = n.properties.map((p) => (p.name && ts.isIdentifier(p.name) ? p.name.text : ""));
      const bind = n.properties.find((p) => p.name && ts.isIdentifier(p.name) && p.name.text === methods.old);
      if (bind?.name && names.includes("keyHandler")) {
        edit(sf.fileName, bind.name.getStart(), bind.name.getEnd(), methods.new);
        report.methods.push(`${lineOf(bind)}: the implementation`);
      }
    });
  }
  return renamesInterface;
}

/** A bundle that takes no options now (R18): report calls still passing them. */
function visitCall(checker: ts.TypeChecker, call: ts.CallExpression) {
  if (!ts.isIdentifier(call.expression) || !call.arguments.length) return;
  const name = call.expression.text;
  const entry = byOld.get(name);
  if (entry?.kind === "rename" && /Setup$/.test(entry.new) && entryAt(checker, call.expression))
    report.bundles.push(`${lineOf(call)}: ${entry.new}() takes no options (R18): ${snippet(call)}`);
}

for (const program of all) {
  const checker = program.getTypeChecker();
  for (const sf of program.getSourceFiles()) {
    if (!sources.has(sf.fileName) || visited.has(sf.fileName)) continue;
    visited.add(sf.fileName);
    const file = sf.fileName;
    walk(sf, (node) => {
      if (ts.isIdentifier(node)) visitIdentifier(checker, file, node);
      else if (ts.isPropertyAccessExpression(node)) visitAccess(checker, file, node);
      else if (ts.isCallExpression(node)) visitCall(checker, node);
    });
  }
}

// ---------------------------------------------------------------------------------------------
// Helpers that go, once nothing points at them

/** Files a helper was deleted from: an import only it used goes too. */
const pruned = new Set<string>();
for (const { file, id, entry } of pendingDeletes) {
  if (helpersFullyRewritten.get(entry.old) === false) {
    report.sites.push(`${lineOf(id)}: ${entry.old} kept: some references weren't rewritten`);
    continue;
  }
  let statement: ts.Node = id.parent;
  while (statement.parent && !ts.isSourceFile(statement.parent)) statement = statement.parent;
  edit(file, statement.getFullStart(), statement.getEnd(), "");
  pruned.add(file);
}

// ---------------------------------------------------------------------------------------------
// Clashes: a new name that something else in the file already uses

/** What a local gets renamed to when a feature takes its name, when its type or value doesn't say (naming.md, R20). */
const localNames: Record<string, string> = {
  link: "href",
  list: "items",
  file: "upload",
  doc: "content",
  text: "content",
  mode: "editorMode",
  code: "source",
  color: "colorValue",
  message: "messageText",
  mentions: "mentionItems",
  comments: "commentItems",
  suggestions: "suggestionItems",
  review: "reviewState",
  placeholder: "placeholderText",
  find: "findState",
  clipboard: "clipboardData",
  mermaid: "mermaidLib",
};
const capital = (name: string) => name[0]?.toUpperCase() + name.slice(1);

/** The scope a local is declared in: what a reference must be inside of for the local to shadow it. */
function scopeOf(decl: ts.Node): ts.Node {
  let node: ts.Node = decl;
  while (ts.isBindingElement(node) || ts.isObjectBindingPattern(node) || ts.isArrayBindingPattern(node)) node = node.parent;
  if (ts.isParameter(node) || ts.isTypeParameterDeclaration(node)) return node.parent;
  if (ts.isVariableDeclaration(node)) {
    const list = node.parent;
    if (ts.isCatchClause(list)) return list;
    const blockScoped = ts.isVariableDeclarationList(list) && list.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const);
    for (let n: ts.Node = list.parent; n; n = n.parent) {
      if (ts.isSourceFile(n) || ts.isFunctionLike(n)) return n;
      if (
        blockScoped &&
        (ts.isBlock(n) || ts.isCaseBlock(n) || ts.isModuleBlock(n) || ts.isForStatement(n) || ts.isForOfStatement(n) || ts.isForInStatement(n))
      )
        return n;
    }
  }
  if (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) return node.parent;
  return node.getSourceFile();
}

/** A name for a local a feature now shadows: from where it is imported, its type, or what it holds. */
const chosen = new Map<string, string>();
function localName(checker: ts.TypeChecker, decl: ts.Declaration, name: string, used: Set<string>): string {
  // Every local of one name in a file takes one new name: they were in separate scopes, and still are.
  const key = `${decl.getSourceFile().fileName}:${name}`;
  const again = chosen.get(key);
  if (again) return again;
  let base: string;
  const value = ts.isVariableDeclaration(decl) ? decl.initializer : undefined;
  if (ts.isImportSpecifier(decl) || ts.isImportClause(decl) || ts.isNamespaceImport(decl)) {
    let d: ts.Node = decl;
    while (!ts.isImportDeclaration(d)) d = d.parent;
    const from = ((d as ts.ImportDeclaration).moduleSpecifier as ts.StringLiteral).text;
    base = from.startsWith("prosemirror-") ? `pm${capital(name)}` : `${name}Import`;
  } else if (value && [...rewritten].some((r) => r.getSourceFile() === decl.getSourceFile() && r.pos >= value.pos && r.end <= value.end))
    base = `${name}Extension`;
  else {
    const named = ts.getNameOfDeclaration(decl);
    const type = named ? checker.getTypeAtLocation(named).getSymbol()?.getName() : undefined;
    if (type === "Node") base = `${name}Node`;
    else if (type && /Element$/.test(type)) base = `${name}Element`;
    else if (type === "Facet") base = `${name}Facet`;
    else if (localNames[name]) base = localNames[name] as string;
    else if (ts.isBindingElement(decl) && ts.isParameter(scopeOf(decl) === decl ? decl : decl.parent.parent)) base = `${name}Option`;
    else base = `${name}Value`;
  }
  let candidate = used.has(base) ? `${name}Value` : base;
  for (let i = 2; used.has(candidate); i++) candidate = `${base}${i}`;
  used.add(candidate);
  chosen.set(key, candidate);
  return candidate;
}

for (const program of all) {
  const checker = program.getTypeChecker();
  for (const [file, names] of introduced) {
    const sf = program.getSourceFile(file);
    if (!sf || !visited.has(file)) continue;
    // A file is read by the first program that held it; read it once.
    if (all.find((p) => p.getSourceFile(file)) !== program) continue;
    const used = new Set<string>();
    walk(sf, (node) => {
      if (ts.isIdentifier(node) && !isPropertyName(node)) used.add(node.text);
    });
    const renamedLocals = new Map<ts.Symbol, string | null>();
    walk(sf, (node) => {
      if (!ts.isIdentifier(node) || rewritten.has(node) || !names.has(node.text) || isPropertyName(node)) return;
      const p = node.parent;
      const raw = ts.isShorthandPropertyAssignment(p) ? checker.getShorthandAssignmentValueSymbol(p) : checker.getSymbolAtLocation(node);
      if (!raw) return;
      const symbol = resolve(checker, node);
      const intro = names.get(node.text) as { symbols: Set<ts.Symbol | undefined>; at: number[] };
      if (symbol && intro.symbols.has(symbol)) return;
      const decl = symbol?.declarations?.[0];
      // The target itself: an export that is, or is being renamed to, this name.
      if (decl && exportedName(decl) && (exportedName(decl) === node.text || byOld.get(exportedName(decl) as string)?.new === node.text)) return;
      const rawDecl = raw.declarations?.[0];
      if (!rawDecl) return;
      if (renamedLocals.get(raw) === null) return;
      const own = rawDecl.getSourceFile() === sf && !exportedName(rawDecl);
      if (!own) {
        if (!renamedLocals.has(raw))
          report.clashes.push(
            `${lineOf(node)}: \`${node.text}\` also names ${rawDecl.getSourceFile().isDeclarationFile ? "a global" : `${rel(rawDecl.getSourceFile().fileName)}'s export`}; rename by hand`,
          );
        renamedLocals.set(raw, null);
        return;
      }
      if (!renamedLocals.has(raw)) {
        // A local shadows only what is inside its scope.
        const scope = scopeOf(rawDecl);
        if (!ts.isSourceFile(scope) && !intro.at.some((at) => at >= scope.pos && at < scope.end)) return void renamedLocals.set(raw, null);
        const to = localName(checker, rawDecl, node.text, used);
        renamedLocals.set(raw, to);
        report.locals.push(`${lineOf(rawDecl)}: \`${node.text}\` → \`${to}\``);
      }
      const to = renamedLocals.get(raw) as string;
      if (ts.isImportSpecifier(p) && p.name === node)
        planOf(p.parent).elements[p.parent.elements.indexOf(p)] = `${p.isTypeOnly ? "type " : ""}${(p.propertyName ?? p.name).getText()} as ${to}`;
      else if (ts.isShorthandPropertyAssignment(p)) edit(file, node.getStart(), node.getEnd(), `${node.text}: ${to}`);
      else if (ts.isBindingElement(p) && p.name === node && !p.propertyName && ts.isObjectBindingPattern(p.parent))
        edit(file, node.getStart(), node.getEnd(), `${node.text}: ${to}`);
      else if (ts.isExportSpecifier(p) && !p.propertyName) edit(file, node.getStart(), node.getEnd(), `${to} as ${node.text}`);
      else edit(file, node.getStart(), node.getEnd(), to);
    });
  }
}

finishLists();

// ---------------------------------------------------------------------------------------------
// Comments, strings and JSX text in the sources, and the docs: the `define*` names, by text

/** What an old name reads as in prose and code samples, and in an import list. */
function written(e: Entry): { call: string; imported: string } | undefined {
  if (!applies.get(e.old)) return undefined;
  switch (e.kind) {
    case "rename":
      return { call: e.new, imported: e.new };
    case "facetOf":
      return { call: `${e.facet}.of`, imported: e.facet as string };
    case "define":
      return { call: `${e.class}.define`, imported: e.class as string };
    case "member":
      return { call: `${e.feature}.${e.member}`, imported: e.feature as string };
    default:
      return undefined;
  }
}
const textual = map.entries.filter((e) => written(e) && (/^define/.test(e.old) || e.kind === "rename"));
const distinctive = (e: Entry) => /^define/.test(e.old);
const pattern = (names: string[]) => (names.length ? new RegExp(`\\b(${names.sort((a, b) => b.length - a.length).join("|")})\\b`, "g") : /(?!)/g);
const definePattern = pattern(textual.filter(distinctive).map((e) => e.old));
// A facet's plural is a common word: rename it in prose only in backticks.
const quotedPattern = pattern(textual.filter((e) => !distinctive(e)).map((e) => e.old));

function renameText(text: string, inImports: boolean): string {
  // `defineBold()` reads `bold()`, and `defineKeymap` reads `keymap.of` but in an import list.
  let out = text.replace(definePattern, (old, _g, offset: number, whole: string) => {
    const w = written(byOld.get(old) as Entry) as { call: string; imported: string };
    // A string that is exactly the name is code comparing names (`text === "definePlugin"`): left for a person.
    const quote = whole[offset - 1];
    if (keepQuoted && (quote === '"' || quote === "'") && whole[offset + old.length] === quote) {
      quoted.push(`${old} in ${quote}${old}${quote}`);
      return old;
    }
    return inImports ? w.imported : w.call;
  });
  out = out.replace(quotedPattern, (old, _g, offset: number, whole: string) =>
    whole[offset - 1] === "`" && whole[offset + old.length] === "`" ? (written(byOld.get(old) as Entry) as { call: string }).call : old,
  );
  return out;
}

/** Exact-name strings left alone, per file (filled while renaming one). */
let quoted: string[] = [];
/** Whether to leave exact-name strings: in code, not in data (a JSON allowlist's `"name"`). */
let keepQuoted = true;

/** The text of a source, with old names renamed in comments, strings and JSX text. */
function renameComments(file: string, text: string): string {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const ranges: [number, number][] = [];
  const seenComments = new Set<number>();
  const comments = (pos: number) => {
    for (const r of [...(ts.getLeadingCommentRanges(text, pos) ?? []), ...(ts.getTrailingCommentRanges(text, pos) ?? [])])
      if (!seenComments.has(r.pos)) seenComments.add(r.pos), ranges.push([r.pos, r.end]);
  };
  walk(sf, (node) => {
    comments(node.getFullStart());
    comments(node.getEnd());
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateLiteralToken(node) || ts.isJsxText(node))
      ranges.push([node.getStart(), node.getEnd()]);
  });
  ranges.sort((a, b) => b[0] - a[0]);
  let out = text;
  for (const [start, end] of ranges) {
    const piece = out.slice(start, end);
    const renamed = renameDoc(piece);
    if (renamed !== piece) out = out.slice(0, start) + renamed + out.slice(end);
  }
  return out;
}

/** A Markdown file or a comment: names in `import { … }` lists read as what is imported, elsewhere as what is called. */
function renameDoc(text: string): string {
  let out = text.replace(/import(\s+type)?\s*\{([^}]*)\}/g, (whole, type: string | undefined, names: string) => {
    const renamed = renameText(names, true);
    if (renamed === names) return whole;
    const unique = [
      ...new Set(
        renamed
          .split(",")
          .map((n) => n.trim())
          .filter(Boolean),
      ),
    ];
    const multiline = names.includes("\n");
    return `import${type ?? ""} {${multiline ? `\n  ${unique.join(",\n  ")},\n` : ` ${unique.join(", ")} `}}`;
  });
  out = renameText(out, false);
  // A named command's keys: `linkPopover.edit.bind([...])` is `linkPopover.edit.keys([...])` (R10).
  if (methods && (interfaceRenames() || exportedInterfaceHas(methods.type, methods.new)))
    out = out.replace(/(\b[a-z]\w*)\.bind\((\[)/g, `$1.${methods.new}($2`);
  return out;
}
function exportedInterfaceHas(type: string, member: string): boolean {
  return (exported.get(type) ?? []).some(
    ({ decl }) => ts.isInterfaceDeclaration(decl) && decl.members.some((m) => m.name && ts.isIdentifier(m.name) && m.name.text === member),
  );
}

// ---------------------------------------------------------------------------------------------
// Write

const changed: string[] = [];
const write = (file: string, before: string, after: string) => {
  for (const q of new Set(quoted)) report.sites.push(`${rel(file)}: a string names ${q}; the code compares names, so change it by hand`);
  quoted = [];
  if (after === before) return;
  changed.push(file);
  if (!check) writeFileSync(file, after);
};
for (const file of new Set([...sources])) {
  const before = readFileSync(file, "utf8");
  const list = [...(edits.get(file)?.values() ?? [])].sort((a, b) => b.start - a.start || b.end - a.end);
  let text = before;
  let floor = Number.POSITIVE_INFINITY;
  for (const e of list) {
    if (e.end > floor) {
      report.sites.push(`${rel(file)}: overlapping edits at ${e.start}; skipped one`);
      continue;
    }
    text = text.slice(0, e.start) + e.text + text.slice(e.end);
    floor = e.start;
  }
  write(file, before, renameComments(file, text));
}
for (const f of [...docs, ...others]) {
  const file = join(root, f);
  keepQuoted = /\.(mjs|js|html)$/.test(f);
  const before = readFileSync(file, "utf8");
  write(file, before, renameDoc(before));
}

if (!check && changed.some((f) => /\.(ts|tsx|mts)$/.test(f))) {
  const biome = join(root, "node_modules/.bin/biome");
  if (existsSync(biome)) {
    try {
      const code = changed.filter((f) => /\.(ts|tsx|mts)$/.test(f));
      if (pruned.size) execFileSync(biome, ["lint", "--write", "--unsafe", "--only=correctness/noUnusedImports", ...pruned], { cwd: root, stdio: "ignore" });
      execFileSync(biome, ["format", "--write", ...code], { cwd: root, stdio: "ignore" });
    } catch {
      report.sites.push("biome format failed: run `npm run format`");
    }
  } else report.sites.push("biome isn't installed: run `npm run format` after `npm ci`");
}

// ---------------------------------------------------------------------------------------------
// Report

const section = (title: string, lines: string[]) => {
  if (!lines.length) return;
  console.log(`\n## ${title} (${lines.length})\n`);
  for (const line of lines) console.log(`- ${line}`);
};
const appliedEntries = [...report.applied.keys()];
console.log(`# Rename pass${check ? " (check: nothing written)" : ""}`);
console.log(
  `\n${appliedEntries.length} of ${map.entries.length} names rewritten at ${[...report.applied.values()].reduce((a, b) => a + b, 0)} references; ${changed.length} files ${check ? "would change" : "changed"}.`,
);
section(
  "Not applied, by hand",
  [...report.skipped].map(([old, why]) => `${old} → ${byOld.get(old)?.new || "(removed)"}: ${why}`),
);
section("Renamed onto an existing facet's of", report.converted);
section("Locals renamed so a new name doesn't shadow them", report.locals);
section("Clashes left", report.clashes);
section("Sites to finish", [...new Set(report.sites)]);
section("Named commands' .bind → .keys", report.methods);
section("Bundles called with options", report.bundles);
if (check) section("Files", changed.map(rel));
