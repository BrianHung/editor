// Fails when a package's source throws or logs other than through core's diagnostics: every error is
// `editorError(code, message)` and every warning `logWarning(code, message)`, so a test or a log can
// switch on its code (docs/api-conventions.md, "Diagnostics"). A code is `<package>/<what>` in
// kebab-case, named for the package that raises it, and keeps one kind of error. The table of codes in
// that section, and core's `DiagnosticCodes` (each code, by the package that raises it), are written
// from the sources: `--write` rewrites them, and a stale one fails.
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import ts from "typescript";

const DOC = "docs/api-conventions.md";
const CODES = "packages/core/src/diagnostic-codes.ts";
const START = "<!-- diagnostics:start -->";
const END = "<!-- diagnostics:end -->";
/** Where a raw throw or log is the point: the helpers themselves. */
const OWN = "packages/core/src/diagnostic.ts";
/** Calls whose first string argument is a code; a helper that forwards a parameter is checked at its callers. */
const RAISERS = { editorError: 0, logWarning: 0, useReadOnce: 1 };
const CODE = /^([a-z-]+)\/[a-z]+(?:-[a-z]+)*$/;

const files = execFileSync("git", ["ls-files", "packages/*/src/**.ts", "packages/*/src/**.tsx"], { encoding: "utf8" })
  .split("\n")
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$|\/test\/|^packages\/test-utils\//.test(f));

const problems = [];
/** Each code, with what raises it and its first message. */
const codes = new Map();

/** A message as the reader sees it, each interpolation named by what it holds. */
function wordsOf(node) {
  if (ts.isStringLiteralLike(node)) return node.text;
  if (!ts.isTemplateExpression(node)) return "…";
  const named = (expression) => (ts.isIdentifier(expression) ? expression.text : ts.isPropertyAccessExpression(expression) ? expression.name.text : "…");
  return node.head.text + node.templateSpans.map((span) => `<${named(span.expression)}>${span.literal.text}`).join("");
}

/** `console.error(editorError(…))`: an error reported rather than thrown, still with its code. */
const logsCoded = (node) => {
  const call = node.parent;
  const [first] = ts.isCallExpression(call) ? call.arguments : [];
  return node.name.text === "error" && first !== undefined && ts.isCallExpression(first) && first.expression.getText() === "editorError";
};

for (const file of files) {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const at = (node) => `${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
  const pkg = file.split("/")[1];
  const visit = (node) => {
    if (file !== OWN) {
      if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && /^(Range|Type)?Error$/.test(node.expression.text))
        problems.push(`${at(node)}: new ${node.expression.text}(…); throw editorError(code, message) instead`);
      if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "console" && !logsCoded(node))
        problems.push(`${at(node)}: console.${node.name.text}; use logWarning(code, message), or log an editorError`);
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && Object.hasOwn(RAISERS, node.expression.text)) {
      const name = node.expression.text;
      const index = RAISERS[name];
      const code = node.arguments[index];
      if (code && ts.isStringLiteral(code)) {
        const owner = CODE.exec(code.text)?.[1];
        if (owner !== pkg) problems.push(`${at(node)}: "${code.text}" isn't a code of ${pkg}: write "${pkg}/<what>" in kebab-case`);
        const options = name === "editorError" ? node.arguments[2] : undefined;
        const kindProp =
          options && ts.isObjectLiteralExpression(options)
            ? options.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === "kind")
            : undefined;
        const kind = name === "editorError" ? (kindProp?.initializer.getText() ?? "Error") : "warning";
        const message = node.arguments[index + 1] ? wordsOf(node.arguments[index + 1]) : "…";
        const seen = codes.get(code.text);
        if (seen && seen.kind !== kind) problems.push(`${at(node)}: "${code.text}" is a ${seen.kind} at ${seen.at}, a ${kind} here`);
        if (!seen) codes.set(code.text, { kind, message, at: at(node) });
      } else if (!(code && ts.isIdentifier(code))) problems.push(`${at(node)}: ${name} needs its code as a string literal`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

const cell = (text) => text.replaceAll("|", "\\|").replaceAll("\n", " ");
const rows = [...codes].sort(([a], [b]) => a.localeCompare(b)).map(([code, { kind, message }]) => `| \`${code}\` | ${kind} | ${cell(message)} |`);
const table = ["| Code | Raised as | Message |", "| --- | --- | --- |", ...rows].join("\n");
const write = process.argv.includes("--write");
/** `file` as it should read: rewritten with `--write`, and a problem when stale. */
function expect(file, written, what) {
  if (write) writeFileSync(file, written);
  else if (written !== readFileSync(file, "utf8")) problems.push(`${file}'s ${what} is stale: run node scripts/check-diagnostics.mjs --write`);
}

const doc = readFileSync(DOC, "utf8");
const start = doc.indexOf(START);
const end = doc.indexOf(END);
if (start < 0 || end < start) problems.push(`${DOC} has no ${START} … ${END} section for the table`);
else expect(DOC, `${doc.slice(0, start + START.length)}\n${table}\n${doc.slice(end)}`, "table of diagnostics");

const entries = [...codes.keys()].sort().map((code) => `  "${code}": "${CODE.exec(code)[1]}";`);
expect(
  CODES,
  `// Written by scripts/check-diagnostics.mjs --write, from the codes the packages raise.

/**
 * Every diagnostic code, by the package that raises it: \`DiagnosticCode\` is one of its keys, so a
 * code autocompletes and a misspelt one doesn't compile. Another package adds its own by declaration
 * merging:
 *
 * \`\`\`ts
 * declare module "@editor-components/core" {
 *   interface DiagnosticCodes {
 *     "wiki/bad-block": "wiki";
 *   }
 * }
 * \`\`\`
 */
export interface DiagnosticCodes {
${entries.join("\n")}
}
`,
  "DiagnosticCodes",
);

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`Every package's error and warning has a code: ${codes.size} codes, each in ${DOC}.`);
