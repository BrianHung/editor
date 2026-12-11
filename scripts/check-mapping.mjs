// Fails on a plugin state's `apply` that maps through `tr.mapping`. A collaboration binding that
// rewrites the document rather than stepping through it (y-prosemirror) replaces it whole on each
// remote change, so its own mapping sends every position to an end of the document. `changedMapping(tr)`
// narrows that step to where the document changed: map positions and decorations kept across
// transactions through it. A command mapping through the steps it made itself is fine.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import ts from "typescript";

const files = execFileSync("git", ["ls-files", "packages/*/src/**.ts", "packages/*/src/**.tsx"], { encoding: "utf8" })
  .split("\n")
  .filter((f) => /\.tsx?$/.test(f));

// The code block's caption, which is being made a node of its own (its attribute and the plugin
// mapping it go then); remove it from here with that change.
const pending = new Set(["packages/code-block/src/options.ts", "packages/code-block/src/react/caption.tsx"]);

const bad = [];
for (const file of files) {
  const text = readFileSync(file, "utf8");
  if (pending.has(file) || !text.includes(".mapping")) continue;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const nameOf = (node) => {
    if ((ts.isMethodDeclaration(node) || ts.isFunctionDeclaration(node)) && node.name) return node.name.getText();
    if ((ts.isArrowFunction(node) || ts.isFunctionExpression(node)) && ts.isPropertyAssignment(node.parent)) return node.parent.name.getText();
    return null;
  };
  const visit = (node, param) => {
    if (ts.isFunctionLike(node) && nameOf(node) === "apply") {
      const first = node.parameters[0];
      param = first && ts.isIdentifier(first.name) ? first.name.text : null;
    }
    if (param && ts.isPropertyAccessExpression(node) && node.name.text === "mapping" && ts.isIdentifier(node.expression) && node.expression.text === param)
      bad.push(`${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
    ts.forEachChild(node, (child) => visit(child, param));
  };
  visit(source, null);
}
for (const at of bad)
  console.error(
    `${at}: a plugin's apply maps through tr.mapping\n  Map through changedMapping(tr), which keeps positions across a whole-document replace (y-prosemirror).`,
  );
if (bad.length) process.exit(1);
