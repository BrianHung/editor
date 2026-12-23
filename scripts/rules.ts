// The checks that read TypeScript, by its syntax tree rather than by line, so a form written across
// lines or spelled another way (`boolean | undefined`, a destructure) can't slip past them.
// scripts/check-api.mjs and scripts/check-helpers.mjs run them; test/checks.test.ts holds each to a
// fixture it must fail.
import ts from "typescript";

const parse = (file: string, text: string) =>
  ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

const lineOf = (source: ts.SourceFile, node: ts.Node) => source.getLineAndCharacterOfPosition(node.getStart()).line + 1;

function walk(node: ts.Node, visit: (node: ts.Node) => void) {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
}

/** Whether a field's type is a boolean once `undefined` is taken out, as `exactOptionalPropertyTypes` writes optional ones. */
function isBoolean(type: ts.TypeNode | undefined): boolean {
  if (!type) return false;
  if (type.kind === ts.SyntaxKind.BooleanKeyword) return true;
  if (!ts.isUnionTypeNode(type)) return false;
  const rest = type.types.filter((t) => t.kind !== ts.SyntaxKind.UndefinedKeyword);
  if (rest.length === 1) return isBoolean(rest[0]);
  return (
    rest.length === 2 &&
    rest.every((t) => ts.isLiteralTypeNode(t) && (t.literal.kind === ts.SyntaxKind.TrueKeyword || t.literal.kind === ts.SyntaxKind.FalseKeyword))
  );
}

export interface BooleanBundle {
  readonly name: string;
  readonly line: number;
  readonly booleans: number;
}

/** Each `…Options` interface in a declaration file with more than `max` boolean fields of its own. */
export function booleanBundles(text: string, max: number): BooleanBundle[] {
  const source = parse("api.d.ts", text);
  const found: BooleanBundle[] = [];
  walk(source, (node) => {
    if (!ts.isInterfaceDeclaration(node) || !node.name.text.endsWith("Options")) return;
    const booleans = node.members.filter((member) => ts.isPropertySignature(member) && isBoolean(member.type)).length;
    if (booleans > max) found.push({ name: node.name.text, line: lineOf(source, node), booleans });
  });
  return found;
}

/** Type arguments that name keys of a type rather than values of one: `Omit<Props, "onClick">`. */
const KEY_TYPES = new Set(["Pick", "Omit", "Exclude", "Extract"]);

/**
 * Each string value of a union in a declaration file written in camelCase rather than kebab-case
 * (`"atCaret"`, not `"at-caret"`), leaving out keys named by `Pick`, `Omit` and indexed access.
 */
export function camelCaseValues(text: string): { line: number; value: string }[] {
  const source = parse("api.d.ts", text);
  const found: { line: number; value: string }[] = [];
  walk(source, (node) => {
    if (!ts.isLiteralTypeNode(node) || !ts.isStringLiteral(node.literal) || !/^[a-z]+[A-Z]/.test(node.literal.text)) return;
    if (!ts.isUnionTypeNode(node.parent)) return;
    for (let at: ts.Node = node.parent; !ts.isSourceFile(at); at = at.parent) {
      if (ts.isIndexedAccessTypeNode(at)) return;
      const name = ts.isTypeReferenceNode(at) ? at.typeName : ts.isExpressionWithTypeArguments(at) ? at.expression : null;
      if (name && ts.isIdentifier(name) && KEY_TYPES.has(name.text)) return;
    }
    found.push({ line: lineOf(source, node), value: node.literal.text });
  });
  return found;
}

/** Products whose names a package's API never has: an entry is named for the format it reads (`./clipboard/block-json`), never the app that writes it. */
export const PRODUCTS = ["notion", "linear", "slack", "chatgpt", "claude", "openai", "anthropic"] as const;

/**
 * Each name and string in an API snapshot (its entries' declarations, each after a `// ./subpath`
 * line) that holds a product's name.
 */
export function productNames(snapshot: string): { entry: string; line: number; name: string }[] {
  const found: { entry: string; line: number; name: string }[] = [];
  let lines = 0;
  for (const section of snapshot.split(/^(?=\/\/ \.)/m)) {
    const entry = /^\/\/ (\S+)/.exec(section)?.[1] ?? ".";
    const source = parse("api.d.ts", section);
    walk(source, (node) => {
      if (!ts.isIdentifier(node) && !ts.isStringLiteralLike(node)) return;
      const product = PRODUCTS.find((name) => node.text.toLowerCase().includes(name));
      if (product) found.push({ entry, line: lines + lineOf(source, node), name: node.text });
    });
    lines += section.split("\n").length - 1;
  }
  return found;
}

/**
 * Editors and apps a doc comment never cites: a published comment says what the code does, and
 * how it compares with another editor is for `docs/naming.md`. Case-sensitive, as words.
 */
const CITED = /\b(?:CodeMirror|Wordgard|Google Docs|Notion|Slack|Linear|ChatGPT|Claude|Tiptap|Lexical|Quill)\b/g;

/** Each product an editor's doc comment (`/** … *\/`) names, by line. */
export function citedProducts(text: string): { line: number; name: string }[] {
  const found: { line: number; name: string }[] = [];
  for (const comment of text.matchAll(/\/\*\*[\s\S]*?\*\//g))
    for (const match of comment[0].matchAll(CITED))
      found.push({ line: text.slice(0, (comment.index ?? 0) + (match.index ?? 0)).split("\n").length, name: match[0] });
  return found;
}

/**
 * Each facet `combine` that keeps its first input (`(xs) => xs[0] ?? …`) without a comment in the
 * three lines above it saying the highest input "wins": two inputs that disagree are dropped silently.
 */
export function firstWins(text: string): { line: number; code: string }[] {
  const lines = text.split("\n");
  const found: { line: number; code: string }[] = [];
  lines.forEach((line, i) => {
    if (!/combine:\s*\((\w+)\)\s*=>\s*\1\[0\]/.test(line)) return;
    if (!lines.slice(Math.max(0, i - 3), i + 1).some((above) => /\bwins\b/.test(above))) found.push({ line: i + 1, code: line.trim() });
  });
  return found;
}

/**
 * Each `catch {` that drops its error without a comment first saying why that is right, and each
 * `try` around a view lookup that throws (`posAtDOM`, `coordsAtPos`), which core's `posAtDOMOrNull`
 * and `coordsAtPosOrNull` answer with null instead.
 */
export function silentCatches(file: string, text: string): { line: number; code: string }[] {
  const found: { line: number; code: string }[] = [];
  const lineAt = (index: number) => text.slice(0, index).split("\n").length;
  for (const match of text.matchAll(/catch\s*\{[ \t]*\n([ \t]*)(\S[^\n]*)/g))
    if (!match[2]?.startsWith("//")) found.push({ line: lineAt(match.index ?? 0), code: `catch { ${match[2]}` });
  if (!file.endsWith("core/src/dom.ts"))
    for (const match of text.matchAll(/try\s*\{[^}]*?\b(posAtDOM|coordsAtPos)\(/g))
      found.push({ line: lineAt(match.index ?? 0), code: `try around ${match[1]}: use ${match[1]}OrNull` });
  return found;
}

export interface Found {
  readonly line: number;
  readonly code: string;
}

const isAttrs = (node: ts.Node): node is ts.PropertyAccessExpression => ts.isPropertyAccessExpression(node) && node.name.text === "attrs";

/**
 * Each read of an attribute by name, which `Attrs` types as `any`: `node.attrs.level`,
 * `node.attrs["level"]`, and `const { level } = node.attrs`. A read by a computed name
 * (`node.attrs[name]`) probes whatever a node has, and copying them all (`{ ...node.attrs }`) reads none.
 */
export function attrsReads(file: string, text: string): Found[] {
  const source = parse(file, text);
  const found: Found[] = [];
  const add = (node: ts.Node) => found.push({ line: lineOf(source, node), code: node.getText().replace(/\s+/g, " ") });
  walk(source, (node) => {
    if (ts.isPropertyAccessExpression(node) && isAttrs(node.expression)) add(node);
    else if (ts.isElementAccessExpression(node) && isAttrs(node.expression) && ts.isStringLiteralLike(node.argumentExpression)) add(node);
    else if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && node.initializer && isAttrs(node.initializer)) add(node);
  });
  return found;
}

/**
 * The --editor-* names `text` sets or reads that `isToken` (the token manifest's) doesn't declare: a
 * typo, or a token a look sets that nothing reads. CSS comments are left out unless `comments`; a
 * name built from parts (`--editor-${scope}-…`) is the manifest's families'.
 */
export function undeclaredTokens(text: string, isToken: (name: string) => boolean, { comments = false } = {}): string[] {
  const code = comments ? text : text.replace(/\/\*[\s\S]*?\*\//g, "");
  const names = new Set([...code.matchAll(/--editor-[\w-]*\w(?![\w$-])/g)].map((match) => match[0]));
  return [...names].filter((name) => !isToken(name)).sort();
}

/**
 * The --editor-* names `text` uses (reads, or sets for a part), and the families it builds names in
 * (a highlighter's `prefix: "--editor-code-"`), which use every token under
 * them. CSS comments are left out.
 */
export function usedTokens(text: string): { names: Set<string>; families: string[] } {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, "");
  const names = new Set([...code.matchAll(/--editor-[\w-]*\w(?![\w$-])/g)].map((match) => match[0]));
  const families = [...code.matchAll(/(--editor-[\w-]*-)(?:\$\{|["'`])/g)].map((match) => match[1] ?? "");
  return { names, families };
}

/** A token as the manifest declares it: its default, or the token read in its place. */
interface Declared {
  value?: string | undefined;
  fallback?: string | undefined;
}

/**
 * Each read in `text` whose fallback isn't the one the manifest declares: one of a token with a
 * default, which never falls back, or of an unset token, to anything but its declared fallback or a
 * token whose own fallbacks reach it (a message's gap between blocks, which falls back to the page's).
 */
export function misreadFallbacks(text: string, declared: ReadonlyMap<string, Declared>): string[] {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, "");
  const reaches = (from: string, to: string) => {
    for (let at: string | undefined = from, n = 0; at && n < 20; at = declared.get(at)?.fallback, n++) if (at === to) return true;
    return false;
  };
  const found = new Set<string>();
  for (const [, name = "", fallback = ""] of code.matchAll(/\(\s*(--editor-[\w-]*\w)\s*,\s*var\(\s*(--editor-[\w-]*\w)/g)) {
    const token = declared.get(name);
    if (!token) continue;
    if (token.value !== undefined) found.add(`${name} falls back to ${fallback}, but has a default, so never falls back`);
    else if (!token.fallback) found.add(`${name} falls back to ${fallback}, which the manifest doesn't declare`);
    else if (!reaches(fallback, token.fallback)) found.add(`${name} falls back to ${fallback}, not ${token.fallback} as the manifest declares`);
  }
  return [...found].sort();
}

/** A token group as the manifest writes it, for the checks on its docs and grouping. */
interface DocumentedGroup {
  readonly heading: string;
  readonly tokens: readonly { readonly name: string; readonly fallback?: string | undefined; readonly doc?: string | undefined }[];
}

const tokenNames = (text: string) => [...new Set([...text.matchAll(/--editor-[\w-]*\w(?![\w$-])/g)].map((match) => match[0]))];
const saysUnset = (text: string) => /\bunset\b|\bfall(?:s|ing)?[ -]?back\b/i.test(text);

/**
 * Each group heading or token doc that says what isn't its own: a heading names what its tokens are
 * for, never a token; a doc names only its group-mates; and neither says a token is unset or what it
 * falls back to, which tokens.css writes from `fallback`.
 */
export function tokenDocProblems(groups: readonly DocumentedGroup[]): string[] {
  const problems: string[] = [];
  for (const group of groups) {
    const at = `the group "${group.heading}"`;
    for (const name of tokenNames(group.heading))
      problems.push(`${at} names ${name} in its heading: say what its tokens are for, and what each does in its own doc`);
    if (saysUnset(group.heading)) problems.push(`${at} says in its heading what is unset or falls back: tokens.css writes that from each token's fallback`);
    const mates = new Set(group.tokens.map((token) => token.name));
    for (const { name, fallback, doc = "" } of group.tokens) {
      for (const other of tokenNames(doc)) {
        if (other === fallback) problems.push(`${name}'s doc names its fallback, ${other}, which tokens.css writes beside it: drop it from the doc`);
        else if (!mates.has(other)) problems.push(`${name}'s doc names ${other}, which isn't in ${at}: say it in words, or group the two together`);
      }
      if (saysUnset(doc)) problems.push(`${name}'s doc says it is unset or falls back, which tokens.css writes from its fallback: drop it from the doc`);
    }
  }
  return problems;
}

/**
 * Each token in a group of two or more that shares no using file with any group-mate (`files`: the
 * files that use each token), so it is filed with tokens it has nothing to do with. A token no file
 * uses is left to the check that it is used, and one in `except` is let be.
 */
export function strayTokens(
  groups: readonly DocumentedGroup[],
  files: ReadonlyMap<string, ReadonlySet<string>>,
  except: ReadonlySet<string> = new Set(),
): string[] {
  const problems: string[] = [];
  for (const group of groups) {
    if (group.tokens.length < 2) continue;
    for (const { name } of group.tokens) {
      const mine = files.get(name);
      if (!mine?.size || except.has(name)) continue;
      const shares = group.tokens.some((other) => other.name !== name && [...(files.get(other.name) ?? [])].some((file) => mine.has(file)));
      if (!shares)
        problems.push(
          `${name} is grouped with tokens no file uses beside it, in the group "${group.heading}": move it to the group of the tokens ${[...mine].join(", ")} use`,
        );
    }
  }
  return problems;
}

/**
 * Facets whose one input holds several things keyed by name, so their names are plural (docs/naming.md,
 * R12): a record of node specs, of node views, of phrases.
 */
export const RECORD_FACETS = new Set(["nodeSpecs", "markSpecs", "nodeViews", "nodeComponents", "markComponents", "phrases"]);

/**
 * Each `Facet.define` whose `name` isn't its binding (a private `…Facet` binding names the facet
 * without the suffix), or whose name is plural when one input isn't a record keyed by name: a facet
 * is named for one input, as `keymap` and `updateListener` are. One record of settings is `…Settings`,
 * a plural noun for one thing. A predicate (`keepsBlockMarks`) reads as a verb, and a name made at run time (a command's `${name} handler`) is the command's.
 */
export function facetNameProblems(file: string, text: string): Found[] {
  const source = parse(file, text);
  const found: Found[] = [];
  walk(source, (node) => {
    if (!ts.isVariableDeclaration(node) || !ts.isIdentifier(node.name) || !node.initializer || !ts.isCallExpression(node.initializer)) return;
    const call = node.initializer;
    const callee = call.expression;
    if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== "define" || !ts.isIdentifier(callee.expression) || callee.expression.text !== "Facet")
      return;
    const spec = call.arguments[0];
    if (!spec || !ts.isObjectLiteralExpression(spec)) return;
    const nameProp = spec.properties.find((p): p is ts.PropertyAssignment => ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && p.name.text === "name");
    if (!nameProp || !ts.isStringLiteral(nameProp.initializer)) return;
    const name = nameProp.initializer.text;
    const binding = node.name.text.replace(/Facet$/, "");
    const code = `${node.name.text}: "${name}"`;
    if (name !== binding) found.push({ line: lineOf(source, node), code: `${code} (the name isn't the binding)` });
    else if (/s$/.test(name) && !RECORD_FACETS.has(name) && !/Settings$/.test(name) && !/^(keeps|is|has)[A-Z]/.test(name))
      found.push({ line: lineOf(source, node), code: `${code} (plural, but one input isn't a record keyed by name)` });
  });
  return found;
}

/**
 * The members of core's namespaces another package's API may name: each the contract of a value it
 * takes or gives (a named command, an effect's type, a spec it defines one with). The rest
 * (`Facet.CombinedConfig`, `Facet.ComputeContext`) are core's own tools for writing a facet: a
 * signature that names one says how it was built, not what it is, so it names a type of its own.
 */
const CONTRACTS: Readonly<Record<string, readonly string[]>> = {
  Command: ["Named", "Spec"],
  StateEffect: ["Type", "Spec"],
  ViewPlugin: ["Spec"],
  Facet: ["Spec"],
};

/** Each core namespace member an API snapshot of another package names that isn't a contract (`CONTRACTS`). */
export function borrowedHelpers(text: string): { line: number; name: string }[] {
  const found: { line: number; name: string }[] = [];
  text.split("\n").forEach((code, i) => {
    for (const [, space = "", member = ""] of code.matchAll(/\b(Command|StateEffect|ViewPlugin|Facet)\.([A-Z]\w*)/g))
      if (!CONTRACTS[space]?.includes(member)) found.push({ line: i + 1, name: `${space}.${member}` });
  });
  return found;
}

/** What changes a transaction: its own setters and steps, or core's helpers that mark one. */
const CHANGES_TR = (tr: string) =>
  new RegExp(
    String.raw`\b${tr}\.(?:set\w*|step|maybeStep|insert\w*|delete\w*|replace\w*|add\w*|remove\w*|split|join|lift|wrap|scrollIntoView|ensureMarks)\(|\b(?:skipHistory|StateEffect\.add|history\.isolate|mode\.\w+)\(\s*${tr}\b`,
  );

/**
 * Each `filterTransaction` that changes the transaction it judges: a filter answers whether a
 * transaction applies, in `state.apply` as in a view, and leaves it as it is. A change it needs is
 * a correction (core's `correction`) or an appended transaction.
 */
export function mutatingFilters(text: string): { line: number; code: string }[] {
  const found: { line: number; code: string }[] = [];
  for (const match of text.matchAll(/filterTransaction(?:\s*:\s*)?\(\s*(\w+)[^)]*\)\s*(?:=>\s*)?\{/g)) {
    const tr = match[1] ?? "tr";
    let depth = 1;
    let i = (match.index ?? 0) + match[0].length;
    const start = i;
    for (; i < text.length && depth > 0; i++) depth += text[i] === "{" ? 1 : text[i] === "}" ? -1 : 0;
    const body = text.slice(start, i);
    if (CHANGES_TR(tr).test(body)) found.push({ line: text.slice(0, match.index).split("\n").length, code: match[0].trim() });
  }
  return found;
}
