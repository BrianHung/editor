// A smell check, not a budget: fails on a function over 80 lines, or a file over 1200, in the
// packages' sources or the registry. A module is as long as its feature is cohesive, the way
// prosemirror-view's input.ts holds all of input handling; split along a seam, never to fit a count.
// scripts/length-allowed.json names those over the bound, each with its length and why; an entry
// can't grow, and one that fits has to go. With --list, prints every function and file over it.
// With --stats, prints the packages' source files' count, median, p90 and max lines, the measure
// docs/rubric.md's C7 reads: a file that exists only as one extension's entry (`/bold`, `/gap-cursor`:
// an export whose folder holds nothing else) isn't counted, as one path per extension is a choice.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { execFileSync } from "node:child_process";
import ts from "typescript";

const BUDGET = 80;
const FILE_BUDGET = 1200;
const files = execFileSync("git", ["ls-files", "packages/*/src/**.ts", "packages/*/src/**.tsx", "apps/demo/registry/**.ts", "apps/demo/registry/**.tsx"], {
  encoding: "utf8",
})
  .split("\n")
  // a registry style's copies are their parts', checked there
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$|\/test\/|^packages\/test-utils\/|^apps\/demo\/registry\/styles\/[\w-]+\//.test(f));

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
const long = new Map();
for (const file of files) {
  const text = readFileSync(file, "utf8");
  const length = text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
  if (length > FILE_BUDGET) long.set(file, { file, name: "(file)", lines: length, at: file });
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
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

if (process.argv.includes("--stats")) {
  const entries = new Set();
  for (const dir of readdirSync("packages")) {
    const manifest = join("packages", dir, "package.json");
    if (!existsSync(manifest)) continue;
    for (const target of Object.values(JSON.parse(readFileSync(manifest, "utf8")).exports ?? {})) {
      const source = typeof target === "object" && target !== null ? target["@editor-components/source"] : undefined;
      if (typeof source === "string") entries.add(join("packages", dir, source));
    }
  }
  // An entry alone in a folder of its own below the package's `src`, other than a `/react` one.
  const alone = (file) =>
    entries.has(file) && !/\/src\/index\.ts$|\/react\/index\.tsx?$/.test(file) && files.filter((f) => dirname(f) === dirname(file)).length === 1;
  const sources = files.filter((f) => f.startsWith("packages/"));
  const lengths = sources
    .filter((f) => !alone(f))
    .map((f) => readFileSync(f, "utf8").trimEnd().split("\n").length)
    .sort((a, b) => a - b);
  const at = (q) => lengths[Math.min(lengths.length - 1, Math.floor(q * lengths.length))];
  console.log(
    `${lengths.length} files, ${sources.length - lengths.length} one-extension entries left out: median ${at(0.5)}, p90 ${at(0.9)}, max ${lengths.at(-1)} lines`,
  );
  process.exit(0);
}

const allowedList = JSON.parse(readFileSync(new URL("./length-allowed.json", import.meta.url), "utf8"));
if (process.argv.includes("--list")) {
  for (const f of [...long.values(), ...found.values()].sort((a, b) => b.lines - a.lines)) console.log(`${f.lines}\t${f.at}\t${f.name}`);
  process.exit(0);
}

/** Fails on what is over `budget` and not allowed, on an entry that grew, and on one that is now stale. */
function check(over, entries, budget, keyOf, advice) {
  const allowed = new Map(entries.map((entry) => [keyOf(entry), entry]));
  let failed = false;
  for (const [key, f] of over) {
    const entry = allowed.get(key);
    if (!entry) console.error(`${f.at}: ${f.name} is ${f.lines} lines\n  Over ${budget}: ${advice}`);
    else if (f.lines > entry.lines) console.error(`${f.at}: ${f.name} grew to ${f.lines} lines; scripts/length-allowed.json allows ${entry.lines}.`);
    else continue;
    failed = true;
  }
  for (const [key, entry] of allowed) {
    if (over.has(key) && over.get(key).lines === entry.lines) continue;
    failed = true;
    console.error(
      over.has(key)
        ? `scripts/length-allowed.json: ${key} is now ${over.get(key).lines} lines; lower its entry to that.`
        : `scripts/length-allowed.json: ${key} fits in ${budget} lines now (or is gone); take its entry out.`,
    );
  }
  return failed;
}

const functionsFail = check(found, allowedList.functions, BUDGET, (a) => `${a.file}: ${a.name}`, "split it into parts (a component) or by concern (a hook).");
const filesFail = check(long, allowedList.files, FILE_BUDGET, (a) => a.file, "look for a seam: two features in one module.");
if (functionsFail || filesFail) process.exit(1);
