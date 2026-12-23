// The freeze pass (docs/api-freeze.md, "Freeze round 2"): the renames three audits asked for before
// the API freezes, applied to the sources, the registry, the demos, the docs and the site's MDX and
// API tables together, so no name is left behind in one of them. Each rule is a pattern and its
// replacement, scoped to the files it may touch; a few rewrite calls (`facetValue(state, f)` is
// `f.get(state)`), which a pattern can't do across lines, through TypeScript's parser. Paths that
// move (`toc` to `table-of-contents`) move with `git mv`. Running it twice changes nothing the
// second time. Not naming.md, rubric.md and api-freeze.md, which quote the old names on purpose, nor
// changelogs, changesets, API snapshots or `apps/demo/public/r`, which are regenerated.
//
//   node scripts/rename/freeze.ts           rename
//   node scripts/rename/freeze.ts --check   list the files it would change; write nothing
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

const check = process.argv.includes("--check");
const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();

/** A rename: `from` (a regular expression's source, global) becomes `to`, in the files `scope` takes. */
interface Rule {
  from: string;
  to: string;
  /** Which files: every text file (the default), or only code (TypeScript and JavaScript). */
  scope?: "code" | "all";
  /** Only files whose path matches. */
  only?: RegExp;
}

// An identifier boundary: not after a word character, `$`, `.` or `-` (a CSS name), and not before a word character or `$`.
const word = (name: string) => `(?<![\\w$.-])${name}(?![\\w$])`;
// A member: `.name`, not followed by a word character.
const member = (owner: string, name: string) => `(?<![\\w$])${owner}\\.${name}(?![\\w$])`;

const RULES: Rule[] = [
  // A. Core primitives.
  { from: word("EffectType"), to: "StateEffectType" },
  { from: word("Effect"), to: "StateEffect" },
  { from: word("onEffect"), to: "effectListener" },
  { from: "Command\\.Options(?![\\w$])", to: "Command.Spec" },
  { from: word("isUndoRedo"), to: "isHistoryTransaction", scope: "all" },
  { from: member("mode", "bookkeeping"), to: "mode.markBookkeeping" },
  { from: member("mode", "directEdit"), to: "mode.markDirect" },
  { from: word("setMode"), to: "mode.set", only: /\.(md|mdx)$|^apps\/site\/src\/docs\/api\.ts$|^packages\/react\/test\/mode-prop/ },
  { from: "core\\.setMode\\(", to: "core.mode.set(", scope: "code" },
  { from: "(?<=[\\w$)\\]])\\.keymap(?![\\w$.(:])", to: ".keyBinding" },
];

// ---------------------------------------------------------------------------------------------
// Files

const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
const skipped = (f: string) =>
  /(^|\/)(CHANGELOG\.md|node_modules\/|dist\/|__snapshots__\/|fixtures\/)/.test(f) ||
  f.startsWith(".changeset/") ||
  f.startsWith("scripts/rename/") ||
  f.startsWith("apps/demo/public/r/") ||
  /(^|\/)package-lock\.json$/.test(f) ||
  ["docs/naming.md", "docs/rubric.md", "docs/api-freeze.md"].includes(f);
const isCode = (f: string) => /\.(ts|tsx|mts|mjs|js)$/.test(f) && !f.endsWith(".d.ts");
const files = tracked.filter((f) => !skipped(f) && (isCode(f) || /\.(md|mdx|json|css)$/.test(f)) && existsSync(join(root, f)));

// ---------------------------------------------------------------------------------------------
// Calls: `facetValue(state, facet)` is `facet.get(state)`.

/** `text` with each call of `name(a, b)` rewritten by `rewrite`, innermost first. */
function rewriteCalls(file: string, text: string, name: string, rewrite: (args: string[]) => string): string {
  for (;;) {
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    let found: ts.CallExpression | undefined;
    const visit = (node: ts.Node) => {
      if (found) return;
      ts.forEachChild(node, visit);
      if (!found && ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === name) found = node;
    };
    visit(source);
    if (!found) return text;
    const call = found;
    const args = call.arguments.map((a) => a.getText(source));
    text = text.slice(0, call.getStart(source)) + rewrite(args) + text.slice(call.end);
  }
}

const simple = (expression: string) => /^[\w$.]+(\(\))?$/.test(expression);
const getCall = ([state, facet]: string[]) =>
  facet === "this" ? `facetValue(${state}, this)` : `${simple(facet ?? "") ? facet : `(${facet})`}.get(${state})`;

// ---------------------------------------------------------------------------------------------
// Imports: a name that moved into a namespace (`Filled` is `Facet.Filled`) is reached through it, and
// an import left unused by a rewrite (`facetValue`) goes.

/** Names that are now members of a namespace a package exports: name → [namespace, package]. */
const INTO_NAMESPACE: Record<string, [string, string]> = {
  Filled: ["Facet", "@editor-components/core"],
  CombinedConfig: ["Facet", "@editor-components/core"],
  ComputeContext: ["Facet", "@editor-components/core"],
  Dependency: ["Facet", "@editor-components/core"],
};
/**
 * Names that are now members of another export: in a file that imports `name` from `from`, the
 * import goes, `ns` is imported in its place, and each use is `to`.
 */
const AS_MEMBER: { name: string; from: RegExp; ns: string; to: string; nsFrom?: string }[] = [
  { name: "setMode", from: /^@editor-components\/core$/, ns: "mode", to: "mode.set" },
];

/** Names a rewrite can leave unused, dropped from an import then. */
const DROPPED_WHEN_UNUSED = ["facetValue", "setMode"];

const importRe = /import\s+(type\s+)?\{([^}]*)\}\s+from\s+"([^"]+)";?/g;

function fixImports(text: string): string {
  // Names moved into a namespace: `Filled<T>` is `Facet.Filled<T>`, imported through `Facet`.
  for (const [name, [ns, pkg]] of Object.entries(INTO_NAMESPACE)) {
    const imported = [...text.matchAll(importRe)].some((m) => m[3] === pkg && m[2]?.split(",").some((s) => s.replace(/^\s*type\s+/, "").trim() === name));
    if (!imported) continue;
    text = text.replace(importRe, (all, typeOnly: string | undefined, names: string, from: string) => {
      if (from !== pkg) return all;
      const kept = names.split(",").filter((s) => s.replace(/^\s*type\s+/, "").trim() !== name);
      const hasNs = kept.some((s) => s.replace(/^\s*type\s+/, "").trim() === ns);
      if (!hasNs) kept.push(typeOnly ? ` ${ns}` : ` type ${ns}`);
      return `import ${typeOnly ?? ""}{${kept.filter((s) => s.trim()).join(",")} } from "${from}";`;
    });
    text = text.replace(new RegExp(`(?<![\\w$.])${name}(?=[<\\s,;)\\]|&])`, "g"), (m, offset: number) => {
      // Not inside an import statement.
      const line = text.slice(text.lastIndexOf("\n", offset) + 1, offset);
      return /^\s*import\b/.test(line) || (/^\s*(type\s+)?\w*\s*$/.test(line) && false) ? m : `${ns}.${name}`;
    });
  }
  for (const { name, from: pkg, ns, to, nsFrom } of AS_MEMBER) {
    let found = false;
    text = text.replace(importRe, (all, typeOnly: string | undefined, names: string, from: string) => {
      if (!pkg.test(from) || typeOnly) return all;
      const list = names
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (!list.includes(name)) return all;
      found = true;
      const kept = list.filter((s) => s !== name);
      if (!nsFrom && !kept.includes(ns)) kept.push(ns);
      const own = kept.length ? `import { ${kept.join(", ")} } from "${nsFrom ? from : from}";` : "";
      return nsFrom ? `${own}${own ? "\n" : ""}import { ${ns} } from "${nsFrom}";` : own;
    });
    if (found) text = text.replace(new RegExp(`(?<![\\w$.])${name}(?![\\w$:])`, "g"), to);
  }
  for (const name of DROPPED_WHEN_UNUSED) {
    const uses = text.match(new RegExp(`(?<![\\w$.])${name}(?![\\w$])`, "g"))?.length ?? 0;
    if (uses !== 1) continue;
    text = text.replace(importRe, (all, typeOnly: string | undefined, names: string, from: string) => {
      const kept = names.split(",").filter((s) => s.trim() !== name);
      if (kept.length === names.split(",").length) return all;
      return kept.some((s) => s.trim()) ? `import ${typeOnly ?? ""}{${kept.join(",")}} from "${from}";` : "";
    });
  }
  return text;
}

// ---------------------------------------------------------------------------------------------

let changed = 0;
for (const f of files) {
  const path = join(root, f);
  const before = readFileSync(path, "utf8");
  let text = before;
  for (const rule of RULES) {
    if (rule.scope === "code" && !isCode(f)) continue;
    if (rule.only && !rule.only.test(f)) continue;
    text = text.replace(new RegExp(rule.from, "g"), rule.to);
  }
  if (isCode(f) && /\.(ts|tsx|mts)$/.test(f) && text.includes("facetValue(")) {
    text = rewriteCalls(f, text, "facetValue", getCall);
  }
  if (/\.(ts|tsx|mts|md|mdx)$/.test(f)) text = fixImports(text);
  if (!isCode(f)) text = text.replace(/facetValue\(([\w$.]+), ([\w$.]+)\)/g, "$2.get($1)");
  if (text === before) continue;
  changed++;
  if (check) console.log(f);
  else writeFileSync(path, text);
}
console.log(`${check ? "Would change" : "Changed"} ${changed} files.`);
