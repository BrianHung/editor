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
 * (`--editor-swatch-ring-${color}`, a highlighter's `prefix: "--editor-code-"`), which use every
 * token under them. CSS comments are left out.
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
