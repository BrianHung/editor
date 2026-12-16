// Fails on a function over 80 lines in the packages' sources or the registry, which people copy: a long
// component is split into parts and a long hook by concern. scripts/length-allowed.json names those not
// split yet, each with its length and why; an entry can't grow, and one that fits the budget has to go,
// so the list only shrinks. With --list, prints every function over the budget, longest first.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import ts from "typescript";

const BUDGET = 80;
const files = execFileSync("git", ["ls-files", "packages/*/src/**.ts", "packages/*/src/**.tsx", "apps/demo/registry/**.ts", "apps/demo/registry/**.tsx"], {
  encoding: "utf8",
})
  .split("\n")
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$|\/test\/|^packages\/test-utils\//.test(f));

/** What a function is called: its own name, the binding or property it is, or the call it is passed to. */
function nameOf(node) {
  if (node.name && ts.isIdentifier(node.name)) return node.name.text;
  if (ts.isConstructorDeclaration(node)) return "constructor";
  const parent = node.parent;
  if ((ts.isVariableDeclaration(parent) || ts.isPropertyAssignment(parent) || ts.isPropertyDeclaration(parent)) && parent.name) return parent.name.getText();
  if (ts.isCallExpression(parent)) {
    const named = ts.isVariableDeclaration(parent.parent) ? parent.parent.name.getText() : null;
    return named ?? `${parent.expression.getText().replace(/\s+/g, "")}()`;
  }
  return "(anonymous)";
}

const found = new Map();
for (const file of files) {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const line = (pos) => source.getLineAndCharacterOfPosition(pos).line + 1;
  const visit = (node, outer) => {
    let inner = outer;
    if (ts.isFunctionLike(node) && "body" in node && node.body) {
      const own = nameOf(node);
      const name = outer && own.endsWith("()") ? `${outer} > ${own}` : own;
      const lines = line(node.getEnd()) - line(node.getStart()) + 1;
      const key = `${file}: ${name}`;
      if (lines > BUDGET && (found.get(key)?.lines ?? 0) < lines) found.set(key, { file, name, lines, at: `${file}:${line(node.getStart())}` });
      inner = name;
    }
    ts.forEachChild(node, (child) => visit(child, inner));
  };
  visit(source, null);
}

const allowedList = JSON.parse(readFileSync(new URL("./length-allowed.json", import.meta.url), "utf8"));
const allowed = new Map(allowedList.map((a) => [`${a.file}: ${a.name}`, a]));
if (process.argv.includes("--list")) {
  for (const f of [...found.values()].sort((a, b) => b.lines - a.lines)) console.log(`${f.lines}\t${f.at}\t${f.name}`);
  process.exit(0);
}
let failed = false;
for (const [key, f] of found) {
  const entry = allowed.get(key);
  if (!entry) console.error(`${f.at}: ${f.name} is ${f.lines} lines\n  Over ${BUDGET}: split it into parts (a component) or by concern (a hook).`);
  else if (f.lines > entry.lines) console.error(`${f.at}: ${f.name} grew to ${f.lines} lines; scripts/length-allowed.json allows ${entry.lines}.`);
  else continue;
  failed = true;
}
for (const [key, entry] of allowed) {
  if (found.has(key) && found.get(key).lines === entry.lines) continue;
  failed = true;
  console.error(
    found.has(key)
      ? `scripts/length-allowed.json: ${key} is now ${found.get(key).lines} lines; lower its entry to that.`
      : `scripts/length-allowed.json: ${key} fits in ${BUDGET} lines now (or is gone); take its entry out.`,
  );
}
if (failed) process.exit(1);
