// Warns about state one editor could leak into another made from the same extension:
// - a module's `let`, its `Map` or `Set`, or an array or object it changes, read inside a plugin:
//   an argument of `plugins.of(…)` or of `new Plugin(…)`.
// - a map or set keyed by an `EditorView`, in a module or a closure: an editor's own state is its
//   plugin view's (core's `ViewPlugin`, reached with `plugin.get(view)`). One keyed by a state (a cache
//   of what a state works out) or a window (what a page shares) is allowed.
// - the global `document` or `window`, which aren't a view's own in an iframe: use
//   `view.dom.ownerDocument` and its `defaultView`. `typeof document` guards are allowed.
// - `instanceof` a DOM constructor (`Element`, `win.Element`, `globalThis.Node`): a global's is false
//   for a node or an event of another window, and a window's is for one of any other. Check
//   `nodeType`, as core's `isDOMElement` and `isDOMNode` do.
// - `new` a DOM constructor from the globals (`new KeyboardEvent`, `new globalThis.ResizeObserver`):
//   take it from the view's window, or don't make one.
// It reads each file alone, by name, so a plugin that reaches a module's state through a helper is
// not seen. scripts/per-view-allowed.json lists the exceptions, each with why. With --strict it
// fails on any other; without, it only warns.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import ts from "typescript";

const files = execFileSync("git", ["ls-files", "packages/*/src/**.ts", "packages/*/src/**.tsx"], { encoding: "utf8" })
  .split("\n")
  .filter((f) => /\.tsx?$/.test(f) && !f.startsWith("packages/test-utils/"));
const allowed = new Set(JSON.parse(readFileSync(new URL("./per-view-allowed.json", import.meta.url), "utf8")).map((a) => `${a.file}: ${a.name}`));
const strict = process.argv.includes("--strict");

/** The page's DOM constructors, which are another window's in an iframe. `DOMRect` is only numbers. */
const DOM =
  /^(Node|Element|Text|Comment|Document|DocumentFragment|ShadowRoot|Window|EventTarget|Range|Selection|DOMParser|XMLSerializer|DataTransfer|Image|Option|Audio|File|ResizeObserver|IntersectionObserver|MutationObserver|(HTML|SVG|MathML)\w*Element|\w*Event)$/;

/** The names a file declares itself, which shadow the globals: core's `html.ts` has its own `Element`. */
function declared(source) {
  const names = new Set();
  const visit = (node) => {
    if (
      (ts.isClassDeclaration(node) ||
        ts.isFunctionDeclaration(node) ||
        ts.isVariableDeclaration(node) ||
        ts.isImportSpecifier(node) ||
        ts.isImportClause(node)) &&
      node.name &&
      ts.isIdentifier(node.name)
    )
      names.add(node.name.text);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return names;
}

const COLLECTIONS = /^(Weak)?(Map|Set)$/;

/** Whether a collection's key type is `EditorView`. */
const byView = (type) => !!type && ts.isTypeReferenceNode(type) && ts.isIdentifier(type.typeName) && type.typeName.text === "EditorView";

const MUTATORS = new Set(["push", "pop", "shift", "unshift", "splice", "sort", "set", "add", "delete", "clear"]);

/** The names `source` changes the contents of: `name.x = …`, `name[i] = …`, `name.push(…)`. */
function changed(source) {
  const names = new Set();
  const visit = (node) => {
    const target =
      ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken
        ? node.left
        : ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && MUTATORS.has(node.expression.name.text)
          ? node.expression
          : null;
    if (target && (ts.isPropertyAccessExpression(target) || ts.isElementAccessExpression(target)) && ts.isIdentifier(target.expression))
      names.add(target.expression.text);
    if (ts.isDeleteExpression(node) && ts.isPropertyAccessExpression(node.expression) && ts.isIdentifier(node.expression.expression))
      names.add(node.expression.expression.text);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return names;
}

/** The names a file's top level holds mutable state in. */
function mutableNames(source) {
  const names = new Set();
  const changes = changed(source);
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    const { flags } = statement.declarationList;
    for (const decl of statement.declarationList.declarations) {
      if (!ts.isIdentifier(decl.name)) continue;
      const init = decl.initializer;
      const collection = init && ts.isNewExpression(init) && ts.isIdentifier(init.expression) && /^(Map|Set)$/.test(init.expression.text);
      const literal = init && (ts.isArrayLiteralExpression(init) || ts.isObjectLiteralExpression(init)) && changes.has(decl.name.text);
      if (!(flags & ts.NodeFlags.Const) || collection || literal) names.add(decl.name.text);
    }
  }
  return names;
}

/** Whether `node` is a reference, not a declaration's name or a property's. */
function isReference(node) {
  const { parent } = node;
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) return false;
  if ((ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent) || ts.isPropertyDeclaration(parent)) && parent.name === node) return false;
  if ((ts.isVariableDeclaration(parent) || ts.isParameter(parent) || ts.isFunctionDeclaration(parent) || ts.isBindingElement(parent)) && parent.name === node)
    return false;
  if (ts.isQualifiedName(parent) || ts.isTypeReferenceNode(parent) || ts.isImportSpecifier(parent) || ts.isExportSpecifier(parent)) return false;
  return true;
}

/** Whether `callee` is `plugins.of`. */
const isPluginsOf = (callee) =>
  ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) && callee.expression.text === "plugins" && callee.name.text === "of";

/** Whether `node` is in what a plugin runs: `plugins.of(…)`'s or `new Plugin(…)`'s arguments. */
function inPlugin(node) {
  for (let at = node.parent; at; at = at.parent) {
    if (ts.isCallExpression(at) && isPluginsOf(at.expression)) return true;
    if (ts.isNewExpression(at) && ts.isIdentifier(at.expression) && at.expression.text === "Plugin") return true;
  }
  return false;
}

const found = [];
for (const file of files) {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const mutable = mutableNames(source);
  const own = declared(source);
  const isDOM = (node) => ts.isIdentifier(node) && DOM.test(node.text) && !own.has(node.text);
  /** A DOM constructor of some window: `win.Element`, `window.Node`, `globalThis.KeyboardEvent`. */
  const isWindowDOM = (node) => ts.isPropertyAccessExpression(node) && DOM.test(node.name.text);
  /** The same, of the globals: `globalThis.Node`, `window.Node`, `self.Node`. */
  const isGlobalDOM = (node) => isWindowDOM(node) && ts.isIdentifier(node.expression) && /^(globalThis|window|self)$/.test(node.expression.text);
  const report = (node, name, why) => {
    if (allowed.has(`${file}: ${name}`)) return;
    found.push(`${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}: ${name}: ${why}`);
  };
  const visit = (node) => {
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.InstanceOfKeyword && (isDOM(node.right) || isWindowDOM(node.right))) {
      const name = node.right.getText(source);
      report(node, name, `\`instanceof ${name}\` is false for one of another window: check \`nodeType\` (core's \`isDOMElement\`, \`isDOMNode\`).`);
    }
    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && COLLECTIONS.test(node.expression.text) && byView(node.typeArguments?.[0]))
      report(node, node.expression.text, "a map by editor view: keep an editor's own state in its plugin view (`ViewPlugin`, `plugin.get(view)`).");
    if (ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName) && COLLECTIONS.test(node.typeName.text) && byView(node.typeArguments?.[0]))
      report(node, node.typeName.text, "a map by editor view: keep an editor's own state in its plugin view (`ViewPlugin`, `plugin.get(view)`).");
    if (ts.isNewExpression(node) && (isDOM(node.expression) || isGlobalDOM(node.expression))) {
      const name = node.expression.getText(source);
      report(node, name, `the global \`${name}\`: take it from the view's window (\`view.dom.ownerDocument.defaultView\`).`);
    }
    if (ts.isIdentifier(node) && isReference(node)) {
      if (mutable.has(node.text) && inPlugin(node))
        report(node, node.text, "a module's mutable state, read by a plugin: keep it in plugin state or its plugin view (`ViewPlugin`).");
      if ((node.text === "document" || node.text === "window") && !ts.isTypeOfExpression(node.parent))
        report(node, node.text, `the global \`${node.text}\`: use the view's own (\`view.dom.ownerDocument\`, its \`defaultView\`).`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

for (const line of found) console[strict ? "error" : "warn"](line);
if (found.length)
  console[strict ? "error" : "warn"](`${found.length} places may share one editor's state with another${strict ? "" : " (a warning until --strict)"}.`);
if (strict && found.length) process.exit(1);
