// Fails when a docs sample, README, registry item or demo passes the `extensions` of a drawn document
// (`Editor.Static`, `Message`, `ChatThread`) made in render: `extensions={[…]}`, or a const made inside
// the component without `useMemo`. Every document drawn with the same value shares one schema, so a
// new value each render makes a schema each time. `Editor.Root` is not checked: it reads its
// `extensions` once, as it mounts, so an array written in place is how it is meant to be used.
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
/** The elements that draw a document with a schema shared by every one given the same extensions. */
const DRAWN = /^(Editor\.Static|Static|Message|Message\.Root|ChatThread)$/;

function check(file, code, offset, found) {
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
    found.push(`${relative(root, file)}:${line + 1 + offset}: ${why}`);
  };
  const visit = (node) => {
    if (
      ts.isJsxAttribute(node) &&
      node.name.getText(source) === "extensions" &&
      DRAWN.test(node.parent.parent.tagName.getText(source)) &&
      node.initializer &&
      ts.isJsxExpression(node.initializer)
    ) {
      const value = node.initializer.expression;
      if (value && !ts.isIdentifier(value) && !ts.isPropertyAccessExpression(value)) report(node, `extensions={${value.getText(source)}} is made in render`);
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
        if (made && !hook && !destructured) report(node, `extensions={${value.text}} is made inside the component: hoist it to module scope or useMemo it`);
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
  console.error(`A drawn document's extensions are made once; these make them in render:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log("Every sample makes a drawn document's extensions once.");
