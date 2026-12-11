// Fails where a transaction the code was given, rather than one it made, is mapped through its own
// `tr.mapping`. A collaboration binding that rewrites the document rather than stepping through it
// (y-prosemirror) replaces it whole on each remote change, so that mapping sends every position to an
// end of the document. `changedMapping(tr)` narrows such a step to where the document changed: map
// positions and decorations kept across transactions through it.
//
// A transaction is given when it is the first parameter of a plugin state's `apply`, of a
// `filterTransaction` or of a `dispatchTransaction`, or one of a list of them (`transactions`, `trs`)
// taken one at a time: `for (const tr of transactions)`, or a callback of `transactions.forEach`,
// `.map`, `.some`, `.reduce` and the like. A command mapping through the steps it made itself is fine.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import ts from "typescript";

const files = execFileSync("git", ["ls-files", "packages/*/src/**.ts", "packages/*/src/**.tsx"], { encoding: "utf8" })
  .split("\n")
  .filter((f) => /\.tsx?$/.test(f));

const GIVEN_TO = new Set(["apply", "filterTransaction", "dispatchTransaction"]);
const LISTS = /^(transactions|trs)$/;

/** The name a function is known by: its own, or the property or variable it is assigned to. */
function nameOf(node) {
  if ((ts.isMethodDeclaration(node) || ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node)) && node.name) return node.name.getText();
  if ((ts.isArrowFunction(node) || ts.isFunctionExpression(node)) && (ts.isPropertyAssignment(node.parent) || ts.isVariableDeclaration(node.parent)))
    return node.parent.name.getText();
  return null;
}

/** Whether `expression` is a list of transactions: `transactions`, `trs`, or a slice of one. */
function isList(expression) {
  if (ts.isIdentifier(expression)) return LISTS.test(expression.text);
  if (ts.isCallExpression(expression) && ts.isPropertyAccessExpression(expression.expression)) return isList(expression.expression.expression);
  return false;
}

/** The names of the transactions `node` is given, by the rules above. */
function givenAt(node) {
  const names = [];
  if (ts.isFunctionLike(node)) {
    const first = node.parameters?.[0];
    if (first && ts.isIdentifier(first.name) && GIVEN_TO.has(nameOf(node) ?? "")) names.push(first.name.text);
    // A callback of a list's method: its element parameter (the second for reduce and reduceRight).
    const call = node.parent;
    if (call && ts.isCallExpression(call) && ts.isPropertyAccessExpression(call.expression) && isList(call.expression.expression)) {
      const element = node.parameters?.[/^reduce/.test(call.expression.name.text) ? 1 : 0];
      if (element && ts.isIdentifier(element.name)) names.push(element.name.text);
    }
  }
  if (ts.isForOfStatement(node) && isList(node.expression) && ts.isVariableDeclarationList(node.initializer)) {
    for (const d of node.initializer.declarations) if (ts.isIdentifier(d.name)) names.push(d.name.text);
  }
  return names;
}

const bad = [];
for (const file of files) {
  const text = readFileSync(file, "utf8");
  if (!text.includes(".mapping")) continue;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (node, given) => {
    const here = givenAt(node);
    if (here.length) given = new Set([...given, ...here]);
    if (ts.isPropertyAccessExpression(node) && node.name.text === "mapping" && ts.isIdentifier(node.expression) && given.has(node.expression.text))
      bad.push(`${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
    ts.forEachChild(node, (child) => visit(child, given));
  };
  visit(source, new Set());
}
for (const at of bad)
  console.error(
    `${at}: maps through the mapping of a transaction it was given\n  Map through changedMapping(tr), which keeps positions across a whole-document replace (y-prosemirror).`,
  );
if (bad.length) process.exit(1);
