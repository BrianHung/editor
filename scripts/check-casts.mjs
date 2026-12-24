// Fails on a cast in the packages' sources: `as X`, `as unknown as`, `@ts-ignore` and `@ts-expect-error`,
// except those scripts/casts-allowed.json names, each a small named helper for what the type system can't
// say. Biome's lint refuses `!` and `any`. With --count, prints every cast instead, with --list each one.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import ts from "typescript";

const files = execFileSync("git", ["ls-files", "packages/*/src/**.ts", "packages/*/src/**.tsx", "apps/demo/registry/**.ts", "apps/demo/registry/**.tsx"], {
  encoding: "utf8",
})
  .split("\n")
  // a registry style's copies are their parts', checked there
  .filter((f) => /\.tsx?$/.test(f) && !f.startsWith("packages/test-utils/") && !/^apps\/demo\/registry\/styles\/[\w-]+\//.test(f));
const allowed = new Set(JSON.parse(readFileSync(new URL("./casts-allowed.json", import.meta.url), "utf8")).map((a) => `${a.file}: ${a.code}`));
const key = (f) => `${f.file}: ${f.code.replace(/\s+/g, " ")}`;
const count = process.argv.includes("--count");

const found = { trusted: [], as: [], nonNull: [], any: [] };
for (const file of files) {
  const text = readFileSync(file, "utf8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const at = (node) => `${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
  const visit = (node) => {
    if (ts.isAsExpression(node) && !(ts.isTypeReferenceNode(node.type) && node.type.typeName.getText() === "const")) {
      if (ts.isAsExpression(node.expression) && node.expression.type.kind === ts.SyntaxKind.UnknownKeyword)
        found.trusted.push({ at: at(node), file, code: node.getText() });
      else if (!(ts.isAsExpression(node.parent) && node.type.kind === ts.SyntaxKind.UnknownKeyword))
        found.as.push({ at: at(node), file, code: node.getText() });
    }
    if (ts.isNonNullExpression(node)) found.nonNull.push({ at: at(node), code: node.getText() });
    if (node.kind === ts.SyntaxKind.AnyKeyword) found.any.push({ at: at(node), code: node.parent.getText() });
    ts.forEachChild(node, visit);
  };
  visit(source);
  for (const m of text.matchAll(/@ts-(ignore|expect-error)/g)) {
    const line = text.slice(0, m.index).split("\n").length;
    found.trusted.push({ at: `${file}:${line}`, file, code: `@ts-${m[1]}` });
  }
}

if (count) {
  for (const [kind, list] of Object.entries(found)) console.log(`${kind}: ${list.length}`);
  if (process.argv.includes("--list"))
    for (const [kind, list] of Object.entries(found)) for (const f of list) console.log(`${kind}\t${f.at}\t${f.code.replace(/\s+/g, " ").slice(0, 140)}`);
} else {
  const bad = [...found.trusted, ...found.as].filter((f) => !allowed.has(key(f)));
  for (const f of bad)
    console.error(
      `${f.at}: ${f.code.replace(/\s+/g, " ").slice(0, 120)}\n  A cast: fix the type, or put it in a small named helper that says why and list it in scripts/casts-allowed.json.`,
    );
  if (bad.length) process.exit(1);
}
