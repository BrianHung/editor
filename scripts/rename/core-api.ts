// The core API pass after apply.ts: Prec for withPriority, Command.define and its namespace, Effect's
// statics, mode's members, names moved between core's entries, and Extension without type arguments.
// Rewrites call sites and imports by the names a file imports from core; run Biome after it.
//
//   node scripts/rename/core-api.ts [files…]
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { relative } from "node:path";
import ts from "typescript";

const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const args = process.argv.slice(2);
const files = args.length
  ? args
  : execFileSync("git", ["ls-files", "*.ts", "*.tsx"], { cwd: root, encoding: "utf8" })
      .split("\n")
      .filter((f) => f && !f.startsWith("packages/core/src/") && !f.startsWith("scripts/rename/") && !f.includes("/public/"))
      .map((f) => `${root}/${f}`);

type Entry = "root" | "binding" | "internal";
const ENTRY_OF: Record<string, Entry> = {
  dispatchTransaction: "binding",
  filterDispatch: "binding",
  addTransactionListener: "binding",
  resolveExtension: "binding",
  isRemoteTransaction: "binding",
  blockMarks: "internal",
  keepsBlockMarks: "internal",
  isInCode: "internal",
  isDOMElement: "internal",
  insertParagraph: "internal",
  InsertParagraphOptions: "internal",
  isComposingKey: "internal",
  ariaKeyShortcuts: "internal",
  isAllowedDocChange: "internal",
  isDirectEdit: "internal",
  isEditorError: "internal",
};
// name → [namespace, member]: the call or reference becomes `namespace.member`.
const MEMBER: Record<string, [string, string]> = {
  defineCommand: ["Command", "define"],
  sequence: ["Command", "sequence"],
  keysOf: ["Command", "keysOf"],
  addEffects: ["Effect", "add"],
  effectValues: ["Effect", "valuesOf"],
  allowDocChange: ["mode", "allowDocChange"],
  directEdit: ["mode", "directEdit"],
  bookkeeping: ["mode", "bookkeeping"],
  defineNodes: ["nodeSpecs", "of"],
  defineMarks: ["markSpecs", "of"],
};
const TYPE_MEMBER: Record<string, string> = { NamedCommand: "Command.Named", CommandOptions: "Command.Options" };
const GONE = new Set(["Priority", "withPriority", "NodesOf", "MarksOf", "EffectType_"]);

function entryOfSpecifier(spec: string, file: string): Entry | null {
  if (spec === "@editor-components/core") return "root";
  if (spec === "@editor-components/core/binding") return "binding";
  if (spec === "@editor-components/core/internal") return "internal";
  if (file.includes("/packages/core/")) {
    if (/^(\.\.\/)+src(\/index)?$/.test(spec)) return "root";
    if (/^(\.\.\/)+src\/binding$/.test(spec)) return "binding";
    if (/^(\.\.\/)+src\/internal$/.test(spec)) return "internal";
  }
  return null;
}
const specifierOf = (entry: Entry, file: string) => {
  if (file.includes("/packages/core/")) {
    const up = relative(file.slice(0, file.lastIndexOf("/")), `${root}/packages/core/src`);
    return entry === "root" ? up : `${up}/${entry}`;
  }
  return entry === "root" ? "@editor-components/core" : `@editor-components/core/${entry}`;
};

let changedFiles = 0;
for (const file of files) {
  const text = readFileSync(file, "utf8");
  if (!/@editor-components\/core|\.\.\/src|prosemirror-state/.test(text)) continue;
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  // name imported → { entry, type-only }
  const imported = new Map<string, { entry: Entry; type: boolean }>();
  const coreImports: ts.ImportDeclaration[] = [];
  let pmCommand: { decl: ts.ImportDeclaration; spec: ts.ImportSpecifier } | null = null;
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue;
    const spec = st.moduleSpecifier.text;
    const entry = entryOfSpecifier(spec, file);
    const named = st.importClause?.namedBindings;
    if (entry && named && ts.isNamedImports(named) && !st.importClause?.name) {
      coreImports.push(st);
      for (const el of named.elements) imported.set(el.name.text, { entry, type: !!st.importClause?.isTypeOnly || el.isTypeOnly });
    }
    if (spec === "prosemirror-state" && named && ts.isNamedImports(named)) {
      const el = named.elements.find((e) => (e.propertyName ?? e.name).text === "Command" && e.name.text === "Command");
      if (el) pmCommand = { decl: st, spec: el };
    }
  }
  const isCoreFile = file.includes("/packages/core/");
  if (!coreImports.length && !(pmCommand && !isCoreFile)) continue;

  const edits: { start: number; end: number; text: string }[] = [];
  const need = new Map<string, { entry: Entry; type: boolean }>();
  const want = (name: string, entry: Entry, type: boolean) => {
    const had = need.get(name);
    need.set(name, { entry, type: had ? had.type && type : type });
  };
  for (const [name, info] of imported) {
    if (GONE.has(name) || MEMBER[name] || TYPE_MEMBER[name]) continue;
    want(name, ENTRY_OF[name] ?? info.entry, info.type);
  }
  if (pmCommand && !isCoreFile) want("Command", "root", true);

  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node)) return;
    // withPriority(x, Priority.level) → Prec.level(x)
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "withPriority" && imported.has("withPriority")) {
      const [ext, level] = node.arguments;
      if (ext && level && ts.isPropertyAccessExpression(level) && ts.isIdentifier(level.expression) && level.expression.text === "Priority") {
        edits.push({ start: node.getStart(sf), end: node.getEnd(), text: `Prec.${level.name.text}(${ext.getText(sf)})` });
        want("Prec", "root", false);
        ts.forEachChild(ext, visit);
        return;
      }
    }
    // priority: Priority.level → prec: Prec.level (Command.define's option)
    if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name) && node.name.text === "priority" && imported.has("Priority")) {
      const v = node.initializer;
      if (ts.isPropertyAccessExpression(v) && ts.isIdentifier(v.expression) && v.expression.text === "Priority") {
        edits.push({ start: node.getStart(sf), end: node.getEnd(), text: `prec: Prec.${v.name.text}` });
        want("Prec", "root", false);
        return;
      }
    }
    if (ts.isIdentifier(node) && imported.has(node.text)) {
      const p = node.parent;
      const isRef = !(ts.isPropertyAccessExpression(p) && p.name === node) && !(ts.isPropertyAssignment(p) && p.name === node) && !ts.isImportSpecifier(p);
      const member = MEMBER[node.text];
      if (member && isRef) {
        const short = ts.isShorthandPropertyAssignment(p) ? `${node.text}: ` : "";
        edits.push({ start: node.getStart(sf), end: node.getEnd(), text: `${short}${member[0]}.${member[1]}` });
        want(member[0], "root", false);
      }
      const typeMember = TYPE_MEMBER[node.text];
      if (typeMember && (ts.isTypeReferenceNode(p) || ts.isExpressionWithTypeArguments(p) || ts.isTypeQueryNode(p))) {
        edits.push({ start: node.getStart(sf), end: node.getEnd(), text: typeMember });
        want("Command", "root", true);
      }
    }
    // Extension<…> → Extension
    if (
      ts.isTypeReferenceNode(node) &&
      ts.isIdentifier(node.typeName) &&
      node.typeName.text === "Extension" &&
      node.typeArguments &&
      imported.has("Extension")
    ) {
      edits.push({ start: node.typeName.getEnd(), end: node.getEnd(), text: "" });
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  // Imports: one declaration per entry, values and types together.
  const byEntry = new Map<Entry, string[]>();
  for (const [name, { entry, type }] of [...need].sort(([a], [b]) => a.localeCompare(b))) {
    const list = byEntry.get(entry) ?? [];
    list.push(type ? `type ${name}` : name);
    byEntry.set(entry, list);
  }
  const decls = (["root", "binding", "internal"] as const)
    .filter((e) => byEntry.get(e)?.length)
    .map((e) => {
      const list = byEntry.get(e) ?? [];
      const allTypes = list.every((n) => n.startsWith("type "));
      return allTypes
        ? `import type { ${list.map((n) => n.slice(5)).join(", ")} } from "${specifierOf(e, file)}";`
        : `import { ${list.join(", ")} } from "${specifierOf(e, file)}";`;
    })
    .join("\n");
  const anchor = coreImports[0] ?? pmCommand?.decl;
  if (!anchor) continue;
  for (const [i, d] of coreImports.entries()) edits.push({ start: d.getStart(sf), end: d.getEnd(), text: i === 0 ? decls : "" });
  if (pmCommand && !isCoreFile) {
    const named = pmCommand.decl.importClause?.namedBindings as ts.NamedImports;
    const rest = named.elements.filter((e) => e !== pmCommand?.spec);
    const restText = rest.length
      ? `import ${pmCommand.decl.importClause?.isTypeOnly ? "type " : ""}{ ${rest.map((e) => e.getText(sf)).join(", ")} } from "prosemirror-state";`
      : "";
    edits.push({ start: pmCommand.decl.getStart(sf), end: pmCommand.decl.getEnd(), text: coreImports.length ? restText : `${restText}\n${decls}` });
  }
  edits.sort((a, b) => b.start - a.start);
  let out = text;
  let last = Number.POSITIVE_INFINITY;
  for (const e of edits) {
    if (e.end > last) continue; // nested: the outer one was taken
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
    last = e.start;
  }
  if (out !== text) {
    writeFileSync(file, out);
    changedFiles++;
  }
}
console.log(`${changedFiles} files changed`);
