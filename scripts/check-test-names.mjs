// Holds test names to one behaviour each: 60 characters or fewer, and no product named. The
// specification goes in the test's body; the name is what a failure prints.
//
//   node scripts/check-test-names.mjs          fail on a name over the limit or naming a product
//   node scripts/check-test-names.mjs --list   every offending name, with its file and line
//   node scripts/check-test-names.mjs --json   every name, as [file, line, name]
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repo = fileURLToPath(new URL("..", import.meta.url));
const MAX = 60;
// Products a name might compare against. Libraries under test (ProseMirror, Yjs, Loro, Automerge) aren't products.
const PRODUCTS =
  /\b(Notion|Linear|Slack|Google|Docs|Word|Claude|ChatGPT|Tiptap|Lexical|Medium|GitHub|Obsidian|Bear|Apple|Craft|Dropbox|Figma|Discord|Confluence|Coda|Quip|Gmail|Outlook|Teams|Jira|Asana|Trello|Substack|Ghost|WordPress|VS ?Code|Xcode|Safari|Pages|Keynote)\b/;
const TEST = /\.(test|spec|fuzz)\.[cm]?[jt]sx?$/;
const ROOTS = ["packages", "apps", "test", "test-react18"];
const CALLEES = new Set(["it", "test", "describe", "bench", "suite"]);

function* files(dir) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (TEST.test(name)) yield path;
  }
}

/** The root identifier of a callee such as `it.each(rows)` or `test.describe.only`. */
function rootOf(node) {
  while (true) {
    if (ts.isIdentifier(node)) return node.text;
    if (ts.isPropertyAccessExpression(node)) node = node.expression;
    else if (ts.isCallExpression(node)) node = node.expression;
    else return null;
  }
}

/** A title's text: a template's placeholders count as `${…}`, as written. */
function titleOf(arg, source) {
  if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) return arg.text;
  if (ts.isTemplateExpression(arg)) return arg.getText(source).slice(1, -1);
  return null;
}

const names = [];
for (const root of ROOTS) {
  for (const file of files(join(repo, root))) {
    const text = readFileSync(file, "utf8");
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const visit = (node) => {
      if (ts.isCallExpression(node) && node.arguments.length && CALLEES.has(rootOf(node.expression) ?? "")) {
        const title = titleOf(node.arguments[0], source);
        if (title !== null) {
          const { line } = source.getLineAndCharacterOfPosition(node.arguments[0].getStart(source));
          names.push([relative(repo, file), line + 1, title]);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
}

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(names));
  process.exit(0);
}

const lengths = names.map(([, , n]) => n.length).sort((a, b) => a - b);
const long = names.filter(([, , n]) => n.length > MAX);
const products = names.filter(([, , n]) => PRODUCTS.test(n));
console.log(
  `test names: ${names.length}, median ${lengths[Math.floor(lengths.length / 2)] ?? 0}, max ${lengths.at(-1) ?? 0}; over ${MAX}: ${long.length}; naming a product: ${products.length}`,
);
if (long.length || products.length) {
  for (const [file, line, name] of [...long, ...products]) console.error(`${file}:${line}: ${name.length} ${JSON.stringify(name)}`);
  process.exit(1);
}
