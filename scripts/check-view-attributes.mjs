// Fails when a package puts attributes on the view by a way of its own. The editable's attributes go
// through `contentAttributes`, a node's or mark's through `nodeAttributes`, `markAttributes` and
// `nodeParts`, and a node view's elements through `setAttributes`: then a user's extension joins or
// overrides any of them, as it does the built-ins'. So a plugin's own `attributes` prop, a
// `classList` write and a `className` assignment are refused outside `core/src/attributes.ts` and `view-attributes.ts`,
// where those facets are drawn.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("..", import.meta.url));
const OWN = ["packages/core/src/attributes.ts", "packages/core/src/view-attributes.ts"];
/** Files whose `className` is no view element's, and why. */
const ALLOWED = new Map([
  ["packages/extensions/src/clipboard/index.ts", "the HTML written to the clipboard for other apps"],
  ["packages/react/src/views.tsx", "React props joined, which React puts on the element"],
]);

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    if (name === "node_modules" || name === "dist" || name === "test") return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

const found = [];
for (const pkg of readdirSync(join(root, "packages"))) {
  const src = join(root, "packages", pkg, "src");
  if (!statSync(join(root, "packages", pkg)).isDirectory()) continue;
  let list;
  try {
    list = files(src);
  } catch {
    continue;
  }
  for (const file of list) {
    const rel = relative(root, file);
    if (OWN.includes(rel) || ALLOWED.has(rel)) continue;
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    const report = (node, why) => {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
      found.push(`${rel}:${line + 1}: ${why}`);
    };
    const visit = (node) => {
      // `props: { attributes }`, a plugin's own root attributes.
      if (
        (ts.isPropertyAssignment(node) || ts.isMethodDeclaration(node) || ts.isShorthandPropertyAssignment(node)) &&
        node.name.getText(source) === "attributes" &&
        ts.isObjectLiteralExpression(node.parent) &&
        ts.isPropertyAssignment(node.parent.parent) &&
        node.parent.parent.name.getText(source) === "props"
      )
        report(node, "a plugin's own `attributes` prop: give them with `contentAttributes.of(…)`");
      if (ts.isPropertyAccessExpression(node) && node.name.text === "classList")
        report(node, "a `classList` write: give classes with `nodeAttributes`, `decorationAttributes` or `setAttributes`");
      if (
        ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        ts.isPropertyAccessExpression(node.left) &&
        node.left.name.text === "className"
      )
        report(node, "a `className` assignment: give classes with `setAttributes`");
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
}

if (found.length) {
  console.error(`Attributes put on the view outside its facets:\n${found.map((f) => `  ${f}`).join("\n")}`);
  process.exit(1);
}
