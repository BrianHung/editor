// Fails when a docs sample, README, registry item or demo passes an editor's `extension` made in
// render: `extension={union(…)}`, or a const made inside the component without `useMemo`. The editor
// builds its state from the extension once, as it mounts, and warns when a render hands it a new one,
// so a sample written that way warns as soon as its component renders again.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("..", import.meta.url));
const skip = new Set(["node_modules", "dist", "out", "public", "e2e", "test", ".next"]);

function files(dir, ext) {
  return readdirSync(dir).flatMap((name) => {
    if (skip.has(name)) return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path, ext) : ext.some((e) => name.endsWith(e)) ? [path] : [];
  });
}

/** The ts, tsx and jsx code blocks of a Markdown or MDX file, each with the line it starts on. */
function blocks(text) {
  const out = [];
  const fence = /^```(tsx?|jsx?)\b[^\n]*\n([\s\S]*?)^```/gm;
  for (const match of text.matchAll(fence)) out.push({ code: match[2], line: text.slice(0, match.index).split("\n").length + 1 });
  return out;
}

/** What an identifier is made from in render: a `const` inside a function, not through a hook. */
const HOOKS = /^(React\.)?use(Memo|State|Ref|Callback)$/;

function check(file, code, offset, problems) {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declarations = new Map();
  const collect = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      const list = declarations.get(node.name.text) ?? [];
      list.push(node);
      declarations.set(node.name.text, list);
    }
    ts.forEachChild(node, collect);
  };
  collect(source);
  const fn = (node) => {
    for (let n = node.parent; n; n = n.parent) if (ts.isFunctionLike(n)) return n;
    return null;
  };
  const report = (node, why) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart());
    problems.push(`${relative(root, file)}:${line + 1 + offset}: ${why}`);
  };
  const visit = (node) => {
    if (ts.isJsxAttribute(node) && node.name.getText(source) === "extension" && node.initializer && ts.isJsxExpression(node.initializer)) {
      const value = node.initializer.expression;
      if (value && !ts.isIdentifier(value) && !ts.isPropertyAccessExpression(value)) report(node, `extension={${value.getText(source)}} is made in render`);
      else if (value && ts.isIdentifier(value)) {
        const here = fn(node);
        // The declaration in scope: the nearest enclosing function's, else the module's.
        const made = (declarations.get(value.text) ?? []).find((d) => {
          const owner = fn(d);
          return owner && here && (owner === here || (owner.pos <= here.pos && here.end <= owner.end));
        });
        const init = made?.initializer;
        const hook = init && ts.isCallExpression(init) && HOOKS.test(init.expression.getText(source));
        const destructured = made && !ts.isIdentifier(made.name);
        if (made && !hook && !destructured) report(node, `extension={${value.text}} is made inside the component: hoist it to module scope or useMemo it`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

const problems = [];
for (const file of [...files(join(root, "apps/demo/registry"), [".tsx"]), ...files(join(root, "apps/demo/src"), [".tsx"])])
  check(file, readFileSync(file, "utf8"), 0, problems);
const docs = [
  ...files(join(root, "apps/site/content"), [".mdx", ".md"]),
  ...files(join(root, "docs"), [".md"]),
  ...files(join(root, "packages"), ["README.md"]),
  join(root, "README.md"),
];
for (const file of docs) for (const { code, line } of blocks(readFileSync(file, "utf8"))) check(file, code, line - 1, problems);

if (problems.length) {
  console.error(`An editor's extension is made once; these make it in render:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log("Every sample makes its editor's extension once.");
