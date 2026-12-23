// The checks that read TypeScript, by its syntax tree rather than by line, so a form written across
// lines or spelled another way (`boolean | undefined`, a destructure) can't slip past them.
// scripts/check-api.mjs and scripts/check-helpers.mjs run them; test/checks.test.ts holds each to a
// fixture it must fail.
import { posix } from "node:path";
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
  reads?: string | undefined;
}

/**
 * Each `var(name, …)` in `code`, with the fallback it gives, balanced to its closing parenthesis. In
 * a Tailwind class (`rounded-[…]`) an underscore is a space, so it is read as one.
 */
function readsIn(code: string): { name: string; fallback: string | undefined }[] {
  const out: { name: string; fallback: string | undefined }[] = [];
  for (const m of code.matchAll(/var\(\s*(--editor-[\w-]*\w)\s*(,?)/g)) {
    if (!m[2]) {
      out.push({ name: m[1] ?? "", fallback: undefined });
      continue;
    }
    let depth = 1;
    let at = (m.index ?? 0) + m[0].length;
    const start = at;
    for (; at < code.length && depth; at++) depth += code[at] === "(" ? 1 : code[at] === ")" ? -1 : 0;
    out.push({
      name: m[1] ?? "",
      fallback: code
        .slice(start, at - 1)
        .replace(/_/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    });
  }
  return out;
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
  // A token left for a look to set reads, until then, what the manifest says it reads.
  for (const { name, fallback } of readsIn(code)) {
    const reads = declared.get(name)?.reads;
    if (reads === undefined) continue;
    if (fallback === undefined) found.add(`${name} is read with nothing in its place, not ${reads} as the manifest declares`);
    else if (fallback !== reads) found.add(`${name} reads ${fallback} in its place, not ${reads} as the manifest declares`);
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

/** Each comment in a file, once: the trivia before and after every token, which is where comments are. */
function commentsOf(source: ts.SourceFile): { pos: number; end: number; text: string }[] {
  const text = source.text;
  const seen = new Set<number>();
  const found: { pos: number; end: number; text: string }[] = [];
  const add = (ranges: ts.CommentRange[] | undefined) => {
    for (const { pos, end } of ranges ?? [])
      if (!seen.has(pos)) {
        seen.add(pos);
        found.push({ pos, end, text: text.slice(pos, end) });
      }
  };
  const visit = (node: ts.Node) => {
    // JSX text is the page's words, where `//` isn't a comment.
    if (node.kind === ts.SyntaxKind.JsxText) return;
    add(ts.getLeadingCommentRanges(text, node.getFullStart()));
    add(ts.getTrailingCommentRanges(text, node.getEnd()));
    for (const child of node.getChildren(source)) visit(child);
  };
  visit(source);
  return found.sort((a, b) => a.pos - b.pos);
}

/** Reads a file of the repository by its path, or answers undefined when there is none. */
export type Load = (file: string) => string | undefined;

interface Scope {
  /** The function a value runs, and the scope of the file it is in: itself, or the function a name of this file or a relative import binds. */
  resolve(value: ts.Expression): { fn: ts.FunctionLikeDeclaration; scope: Scope } | null;
  /** The function a name of this file binds, or one it imports by a relative path. */
  named(name: string): { fn: ts.FunctionLikeDeclaration; scope: Scope } | null;
  /** The names bound to a set or a map made here. */
  readonly collections: ReadonlySet<string>;
  /** The name an import of another package is exported by. */
  original(name: string): string;
}

const MODULE_FILES = [".ts", ".tsx", "/index.ts", "/index.tsx"];

/** The names of a file, followed into the files of its package it imports by a relative path. */
function scopeOf(file: string, source: ts.SourceFile, load: Load, scopes = new Map<string, Scope | null>()): Scope {
  const named = new Map<string, ts.FunctionLikeDeclaration>();
  const collections = new Set<string>();
  const imported = new Map<string, { name: string; from: string }>();
  walk(source, (node) => {
    if (ts.isFunctionDeclaration(node) && node.name && node.body) named.set(node.name.text, node);
    else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const value = unwrap(node.initializer);
      if (ts.isArrowFunction(value) || ts.isFunctionExpression(value)) named.set(node.name.text, value);
      else if (ts.isNewExpression(value) && ts.isIdentifier(value.expression) && /^(?:Weak)?(?:Set|Map)$/.test(value.expression.text))
        collections.add(node.name.text);
    } else if (ts.isImportSpecifier(node) && ts.isStringLiteral(node.parent.parent.parent.moduleSpecifier))
      imported.set(node.name.text, { name: (node.propertyName ?? node.name).text, from: node.parent.parent.parent.moduleSpecifier.text });
    else if (ts.isExportSpecifier(node) && node.parent.parent.moduleSpecifier && ts.isStringLiteral(node.parent.parent.moduleSpecifier))
      imported.set(node.name.text, { name: (node.propertyName ?? node.name).text, from: node.parent.parent.moduleSpecifier.text });
  });
  const other = (from: string): Scope | null => {
    if (!from.startsWith(".")) return null;
    const base = posix.join(posix.dirname(file), from).replace(/\.js$/, "");
    for (const target of MODULE_FILES.map((ext) => base + ext)) {
      if (scopes.has(target)) return scopes.get(target) ?? null;
      const text = load(target);
      if (text === undefined) continue;
      scopes.set(target, null);
      const scope = scopeOf(target, parse(target, text), load, scopes);
      scopes.set(target, scope);
      return scope;
    }
    return null;
  };
  const scope: Scope = {
    resolve(value) {
      const inner = unwrap(value);
      if (ts.isArrowFunction(inner) || ts.isFunctionExpression(inner)) return { fn: inner, scope };
      return ts.isIdentifier(inner) ? scope.named(inner.text) : null;
    },
    named(name) {
      const fn = named.get(name);
      if (fn) return { fn, scope };
      const from = imported.get(name);
      const there = from && other(from.from);
      return from && there ? there.named(from.name) : null;
    },
    collections,
    original: (name) => imported.get(name)?.name ?? name,
  };
  return scope;
}

const unwrap = (node: ts.Expression): ts.Expression =>
  ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isNonNullExpression(node)
    ? unwrap(node.expression)
    : node;

/** Whether a type, as written, names `Transaction` (or a `Transform`) anywhere in it. */
const namesTransaction = (type: ts.Node | undefined): boolean => {
  let found = false;
  if (type)
    walk(type, (node) => {
      if (ts.isTypeReferenceNode(node) && /^(?:Transaction|Transform)$/.test(node.typeName.getText())) found = true;
    });
  return found;
};

/**
 * What a function given a transaction does with its answer: `rewrite` returns a transaction (a path
 * only a view runs, which `state.apply` skips), `change` returns nothing (a correction, made to change
 * it), and `answer` returns what it read.
 */
type Role = "rewrite" | "change" | "answer";

const roleOf = (type: ts.FunctionTypeNode): Role =>
  namesTransaction(type.type) ? "rewrite" : type.type.kind === ts.SyntaxKind.VoidKeyword ? "change" : "answer";

export interface TransactionFacet {
  readonly file: string;
  readonly line: number;
  readonly role: Role;
  /** The positions of its input's parameters that are the transaction. */
  readonly transactions: readonly number[];
}

/** Each facet in `files` whose input is a function given a transaction, by its binding. */
export function transactionFacets(files: readonly { file: string; text: string }[]): Map<string, TransactionFacet> {
  const found = new Map<string, TransactionFacet>();
  for (const { file, text } of files) {
    const source = parse(file, text);
    walk(source, (node) => {
      if (!ts.isVariableDeclaration(node) || !ts.isIdentifier(node.name) || !node.initializer) return;
      const call = unwrap(node.initializer);
      if (!ts.isCallExpression(call) || call.expression.getText() !== "Facet.define") return;
      const input = call.typeArguments?.[0];
      if (!input || !ts.isFunctionTypeNode(input)) return;
      const transactions = input.parameters.flatMap((p, i) => (namesTransaction(p.type) ? [i] : []));
      if (transactions.length) found.set(node.name.text, { file, line: lineOf(source, node), role: roleOf(input), transactions });
    });
  }
  return found;
}

/**
 * The transaction's one method that reads it. Each other method of `Transaction` and `Transform`
 * changes it: those that return `this`, and `maybeStep`.
 */
const READS_TRANSACTION = new Set(["getMeta"]);

/**
 * Helpers of other modules a judge may hand its transaction, each of which reads it and returns what
 * it read. A helper of the same file is read for what it does; any other is taken to change it.
 */
const READERS = new Set([
  "isRemoteTransaction",
  "isHistoryTransaction",
  "isOwnUndoEvent",
  "isAllowedDocChange",
  "isDirectEdit",
  "imeCompositionOf",
  "skipsHistory",
  "effectValues",
  "effectsIn",
  "changedMapping",
  "positionFinderOf",
  "StateEffect.valuesOf",
  // Core's: what a transaction is recorded as, by rewrites that leave it as it is.
  "rewritten",
  // prosemirror-suggest-changes' record of a transaction, made on one of its own.
  "transformToSuggestionTransaction",
]);

/** Helpers of core's that read one argument, by its position, and change another: `copyMeta(from, to)`. */
const READS_ARGUMENT: Readonly<Record<string, readonly number[]>> = { carryOver: [0], copyMeta: [0], copyTransaction: [0] };

/** The methods by which a set or a map records a value without changing it. */
const RECORDS = new Set(["add", "has", "get", "set", "delete"]);

const isAssigned = (node: ts.Node) => {
  const parent = node.parent;
  if (ts.isBinaryExpression(parent))
    return parent.left === node && parent.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && parent.operatorToken.kind <= ts.SyntaxKind.LastAssignment;
  const steps = (op: ts.SyntaxKind) => op === ts.SyntaxKind.PlusPlusToken || op === ts.SyntaxKind.MinusMinusToken;
  return ts.isDeleteExpression(parent) || ((ts.isPrefixUnaryExpression(parent) || ts.isPostfixUnaryExpression(parent)) && steps(parent.operator));
};

/** Whether `name` is a parameter in scope at `node` typed as a function that answers (not one that changes or rewrites). */
function isAnswerParameter(node: ts.Node, name: string): boolean {
  for (let at: ts.Node | undefined = node; at; at = at.parent)
    if (ts.isFunctionLike(at))
      for (const p of at.parameters)
        if (ts.isIdentifier(p.name) && p.name.text === name) return !!p.type && ts.isFunctionTypeNode(p.type) && roleOf(p.type) === "answer";
  return false;
}

/**
 * Where `fn` changes its parameter at `index`: calls a method of it but `getMeta`, assigns to it,
 * or hands it to a helper that may change it. A helper of the same file is followed; one of another
 * module must be one of `READERS`, a parameter typed as a function that answers, or a set or map
 * that records it. Null when it only reads it.
 */
function changeOf(fn: ts.FunctionLikeDeclaration, index: number, scope: Scope, seen = new Set<ts.Node>()): ts.Node | null {
  const param = fn.parameters[index];
  if (!fn.body || !param || !ts.isIdentifier(param.name) || seen.has(fn)) return null;
  seen.add(fn);
  const names = new Set([param.name.text]);
  let found: ts.Node | null = null;
  const handedTo = (call: ts.CallExpression | ts.NewExpression, arg: ts.Node): ts.Node | null => {
    const at = call.arguments?.indexOf(arg as ts.Expression) ?? -1;
    const callee = unwrap(call.expression);
    if (ts.isNewExpression(call)) return call;
    if (ts.isIdentifier(callee)) {
      const original = scope.original(callee.text);
      if (READERS.has(original) || READS_ARGUMENT[original]?.includes(at) || isAnswerParameter(call, callee.text)) return null;
      const helper = scope.resolve(callee);
      return !helper || changeOf(helper.fn, at, helper.scope, seen) ? call : null;
    }
    if (ts.isPropertyAccessExpression(callee)) {
      if (READERS.has(callee.getText())) return null;
      if (ts.isIdentifier(callee.expression) && scope.collections.has(callee.expression.text) && RECORDS.has(callee.name.text)) return null;
    }
    return call;
  };
  const visit = (node: ts.Node) => {
    if (found) return;
    // A function within that names a parameter the same has its own.
    if (ts.isFunctionLike(node) && node !== fn && node.parameters.some((p) => ts.isIdentifier(p.name) && names.has(p.name.text))) return;
    if (ts.isIdentifier(node) && names.has(node.text) && node !== param.name) {
      const parent = node.parent;
      if ((ts.isPropertyAccessExpression(parent) && parent.name === node) || (ts.isPropertyAssignment(parent) && parent.name === node)) return;
      if (ts.isVariableDeclaration(parent) && parent.initializer === node && ts.isIdentifier(parent.name)) names.add(parent.name.text);
      else if ((ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent)) && parent.expression === node) {
        const member = ts.isPropertyAccessExpression(parent) ? parent.name.text : "";
        const call = parent.parent;
        if ((ts.isCallExpression(call) && call.expression === parent && !READS_TRANSACTION.has(member)) || isAssigned(parent)) found = parent.parent;
      } else if ((ts.isCallExpression(parent) || ts.isNewExpression(parent)) && parent.arguments?.includes(node)) found = handedTo(parent, node);
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(fn.body);
  seen.delete(fn);
  return found;
}

/**
 * Each judge of a transaction that changes the transaction it judges: a `filterTransaction`, as a
 * method or a function, and each input of a facet (`transactionFacets`) that answers a question about
 * one. A judge answers, in `state.apply` as in a view, and leaves the transaction as it is; a change
 * it needs is a correction (core's `correction`) or an appended transaction. A rewrite (core's
 * `rewrite`, which `state.apply` runs as a view does) makes another transaction and leaves the one it
 * is given as it is, so its inputs are held to the same; a facet that rewrites anywhere else is one
 * only a view would run.
 */
export function mutatingFilters(file: string, text: string, facets: ReadonlyMap<string, TransactionFacet> = new Map(), load: Load = () => undefined): Found[] {
  const source = parse(file, text);
  const scope = scopeOf(file, source, load);
  const found: Found[] = [];
  const judge = (at: ts.Node, value: ts.Expression | ts.FunctionLikeDeclaration, transactions: readonly number[], what: string) => {
    const resolved = ts.isFunctionLike(value) ? { fn: value, scope } : scope.resolve(value);
    if (!resolved) {
      if (!READERS.has(scope.original(value.getText())))
        found.push({ line: lineOf(source, at), code: `${what}: \`${value.getText()}\` can't be read here; give it a function of this file` });
      return;
    }
    for (const index of transactions) {
      const change = changeOf(resolved.fn, index, resolved.scope);
      if (change) found.push({ line: lineOf(source, change), code: `${what}: ${change.getText().replace(/\s+/g, " ").slice(0, 80)}` });
    }
  };
  walk(source, (node) => {
    if (ts.isMethodDeclaration(node) && node.name.getText() === "filterTransaction") judge(node, node, [0], "filterTransaction");
    else if ((ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) && node.name.getText() === "filterTransaction")
      judge(node, ts.isPropertyAssignment(node) ? node.initializer : node.name, [0], "filterTransaction");
    else if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "of" && node.arguments[0]) {
      const name = node.expression.expression;
      const facet = facets.get(ts.isPropertyAccessExpression(name) ? name.name.text : name.getText());
      if (facet?.role === "rewrite" && !isCore(facet.file))
        found.push({ line: lineOf(source, node), code: `${name.getText()}.of: rewrites a transaction, which only a view runs; make it a correction` });
      else if (facet && facet.role !== "change") judge(node, node.arguments[0], facet.transactions, `${name.getText()}.of`);
    }
  });
  for (const [name, facet] of facets)
    if (facet.file === file && facet.role === "rewrite" && !isCore(facet.file))
      found.push({ line: facet.line, code: `${name}: a facet that rewrites a transaction, which only a view runs; make it a correction` });
  return found.sort((a, b) => a.line - b.line);
}

/** Whether `file` is core's source, whose rewrites `state.apply` runs (`packages/core/src/correct.ts`). */
const isCore = (file: string) => /(?:^|\/)packages\/core\/src\//.test(file.replaceAll("\\", "/"));

/** Whether a `combine` gives back one of its inputs, as `xs[0]`, `xs.at(-1)`, `xs.find(…)`, or a destructured `[first]`. */
function keepsOneInput(fn: ts.FunctionLikeDeclaration): boolean {
  const param = fn.parameters[0];
  if (!param || !fn.body) return false;
  const inputs = new Set<string>();
  const elements = new Set<string>();
  const bindElements = (pattern: ts.ArrayBindingPattern) => {
    for (const element of pattern.elements)
      if (ts.isBindingElement(element) && !element.dotDotDotToken && ts.isIdentifier(element.name)) elements.add(element.name.text);
  };
  if (ts.isIdentifier(param.name)) inputs.add(param.name.text);
  else if (ts.isArrayBindingPattern(param.name)) bindElements(param.name);
  const rootsAtInputs = (node: ts.Expression): boolean => {
    const at = unwrap(node);
    if (ts.isIdentifier(at)) return inputs.has(at.text);
    if (ts.isCallExpression(at) && ts.isPropertyAccessExpression(at.expression)) return rootsAtInputs(at.expression.expression);
    return false;
  };
  const isOneInput = (node: ts.Expression): boolean => {
    const at = unwrap(node);
    if (ts.isBinaryExpression(at) && (at.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken || at.operatorToken.kind === ts.SyntaxKind.BarBarToken))
      return isOneInput(at.left);
    if (ts.isConditionalExpression(at)) return isOneInput(at.whenTrue) || isOneInput(at.whenFalse);
    if (ts.isIdentifier(at)) return elements.has(at.text);
    if (ts.isElementAccessExpression(at)) return rootsAtInputs(at.expression);
    return (
      ts.isCallExpression(at) &&
      ts.isPropertyAccessExpression(at.expression) &&
      /^(?:at|find|findLast)$/.test(at.expression.name.text) &&
      rootsAtInputs(at.expression.expression)
    );
  };
  const returned: ts.Expression[] = [];
  if (!ts.isBlock(fn.body)) returned.push(fn.body);
  else
    walk(fn.body, (node) => {
      if (ts.isReturnStatement(node) && node.expression) returned.push(node.expression);
      else if (ts.isVariableDeclaration(node) && node.initializer && rootsAtInputs(node.initializer)) {
        if (ts.isArrayBindingPattern(node.name)) bindElements(node.name);
      } else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && isOneInput(node.initializer)) elements.add(node.name.text);
    });
  return returned.some(isOneInput);
}

/**
 * Each facet `combine` that gives back one of its inputs, however it picks it, without a comment
 * on its facet (or within it, above `combine`) saying the highest, or the last, input "wins": two
 * inputs that disagree are otherwise dropped silently.
 */
export function firstWins(file: string, text: string): Found[] {
  const source = parse(file, text);
  const comments = commentsOf(source);
  const found: Found[] = [];
  walk(source, (node) => {
    if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression) || node.expression.name.text !== "define") return;
    const spec = node.arguments[0];
    if (!spec || !ts.isObjectLiteralExpression(spec)) return;
    for (const prop of spec.properties) {
      if (prop.name?.getText() !== "combine") continue;
      const fn = ts.isMethodDeclaration(prop) ? prop : ts.isPropertyAssignment(prop) ? unwrap(prop.initializer) : null;
      if (!fn || !(ts.isMethodDeclaration(fn) || ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) || !keepsOneInput(fn)) continue;
      let statement: ts.Node = node;
      while (!ts.isSourceFile(statement.parent) && !ts.isBlock(statement.parent)) statement = statement.parent;
      const says = comments.some((c) => c.pos >= statement.getFullStart() && c.end <= prop.getStart() && /\bwins\b/.test(c.text));
      if (!says) found.push({ line: lineOf(source, prop), code: prop.getText().replace(/\s+/g, " ").slice(0, 80) });
    }
  });
  return found;
}

/**
 * Editors and apps a doc comment never cites: a published comment says what the code does, and how
 * it compares with another editor is for `docs/naming.md`. Names that are no English word are
 * matched in any case; those that are (Notion, Linear, Word…) only as the product spells them.
 * ProseMirror is the library the editor is built on, so naming it says what the code does.
 */
const CITED = [
  /\b(?:codemirror|wordgard|tiptap|chatgpt|claude|openai|anthropic|ckeditor|google|microsoft|confluence|dropbox)\b/gi,
  /\b(?:Notion|Slack|Linear|Lexical|Quill|Slate|Coda|Craft|Bear|Obsidian|MS Word)\b/g,
];

/** Each product an editor's doc comment (`/** … *\/`) names, by line. */
export function citedProducts(file: string, text: string): { line: number; name: string }[] {
  const source = parse(file, text);
  const found: { line: number; name: string }[] = [];
  for (const comment of commentsOf(source)) {
    if (!comment.text.startsWith("/**") || comment.text === "/**/") continue;
    for (const pattern of CITED)
      for (const match of comment.text.matchAll(pattern))
        found.push({ line: source.getLineAndCharacterOfPosition(comment.pos + (match.index ?? 0)).line + 1, name: match[0] });
  }
  return found.sort((a, b) => a.line - b.line);
}

/** Whether `body` throws, outside the functions within it. */
const throws = (body: ts.Node): boolean => {
  let found = false;
  const visit = (node: ts.Node) => {
    if (found || (ts.isFunctionLike(node) && node !== body)) return;
    if (ts.isThrowStatement(node)) found = true;
    else ts.forEachChild(node, visit);
  };
  ts.forEachChild(body, visit);
  return found;
};

/** Whether `name` is read anywhere in `body`. */
const reads = (body: ts.Node, name: string): boolean => {
  let found = false;
  walk(body, (node) => {
    if (ts.isIdentifier(node) && node.text === name && !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)) found = true;
  });
  return found;
};

/**
 * Each `catch` that drops its error (with no binding, or one it never reads, and no `throw`) without a
 * comment saying why that is right: within the clause, or above or within a promise's `.catch(…)`; and each `try`
 * around a view lookup that throws (`posAtDOM`, `coordsAtPos`), which core's `posAtDOMOrNull` and
 * `coordsAtPosOrNull` answer with null instead.
 */
export function silentCatches(file: string, text: string): Found[] {
  const source = parse(file, text);
  const comments = commentsOf(source);
  const found: Found[] = [];
  const explained = (from: number, node: ts.Node) => comments.some((c) => c.pos >= from && c.end <= node.getEnd());
  const statementOf = (node: ts.Node) => {
    let at = node;
    while (!ts.isSourceFile(at.parent) && !ts.isBlock(at.parent)) at = at.parent;
    return at;
  };
  const drops = (binding: ts.BindingName | undefined, body: ts.Node) => !throws(body) && !(binding && (!ts.isIdentifier(binding) || reads(body, binding.text)));
  walk(source, (node) => {
    if (ts.isCatchClause(node) && drops(node.variableDeclaration?.name, node.block) && !explained(node.getStart(), node))
      found.push({ line: lineOf(source, node), code: node.getText().replace(/\s+/g, " ").slice(0, 60) });
    else if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "catch" && node.arguments[0]) {
      const handler = unwrap(node.arguments[0]);
      if (
        (ts.isArrowFunction(handler) || ts.isFunctionExpression(handler)) &&
        drops(handler.parameters[0]?.name, handler.body) &&
        !explained(statementOf(node).getFullStart(), handler)
      )
        found.push({ line: lineOf(source, node), code: `.catch(${handler.getText().replace(/\s+/g, " ").slice(0, 50)})` });
    } else if (ts.isTryStatement(node) && !file.endsWith("core/src/dom.ts"))
      walk(node.tryBlock, (inner) => {
        if (ts.isCallExpression(inner) && ts.isPropertyAccessExpression(inner.expression) && /^(?:posAtDOM|coordsAtPos)$/.test(inner.expression.name.text)) {
          const name = inner.expression.name.text;
          found.push({ line: lineOf(source, inner), code: `try around ${name}: use ${name}OrNull` });
        }
      });
  });
  return found.sort((a, b) => a.line - b.line);
}

/**
 * The members of core's namespaces another package's API may name: each the contract of a value it
 * takes or gives (a named command, an effect's type, a spec it defines one with). The rest
 * (`Facet.ComputeContext`, `Facet.Dependency`) are core's own tools for writing a facet: a
 * signature that names one says how it was built, not what it is, so it names a type of its own.
 */
const CONTRACTS: Readonly<Record<string, readonly string[]>> = {
  Command: ["Named", "Spec"],
  StateEffect: ["Type", "Spec"],
  ViewPlugin: ["Spec"],
  Facet: ["Spec"],
};

/** TypeScript's types that make one type of another: a signature that names one says how its type was built. */
const DERIVED = new Set(["Pick", "Omit", "Partial", "Required"]);

/** The name a type reference, or a type an interface extends, is written with, and its arguments. */
function referenceOf(node: ts.Node): { name: string; args: readonly ts.TypeNode[] } | null {
  const name = ts.isTypeReferenceNode(node) ? node.typeName : ts.isExpressionWithTypeArguments(node) ? node.expression : null;
  if (!name) return null;
  const last = ts.isQualifiedName(name) ? name.right.text : ts.isPropertyAccessExpression(name) ? name.name.text : ts.isIdentifier(name) ? name.text : "";
  return { name: last, args: (node as ts.TypeReferenceNode | ts.ExpressionWithTypeArguments).typeArguments ?? [] };
}

const derivedOf = (node: ts.Node) => {
  const ref = referenceOf(node);
  const bare = ts.isTypeReferenceNode(node) ? ts.isIdentifier(node.typeName) : ts.isExpressionWithTypeArguments(node) && ts.isIdentifier(node.expression);
  return ref && DERIVED.has(ref.name) && bare ? ref : null;
};

/**
 * Whether a type is a React component's props, which a part composes from another's (`Omit<…Props,
 * "ref">`), as React's own types do: a type named `…Props` or `…Attributes`, React's `ComponentProps`,
 * a component's type (`typeof Root`), or such a type built from one.
 */
function isProps(type: ts.TypeNode): boolean {
  if (ts.isParenthesizedTypeNode(type)) return isProps(type.type);
  if (ts.isTypeQueryNode(type)) return true;
  if (ts.isIntersectionTypeNode(type)) return type.types.some(isProps);
  const ref = referenceOf(type);
  if (!ref) return false;
  if (DERIVED.has(ref.name)) return !!ref.args[0] && isProps(ref.args[0]);
  return /(?:Props|Attributes)$|^ComponentProps/.test(ref.name);
}

/**
 * Whether a `Partial` is the type of a parameter (or it and `undefined`), of one named type: a change
 * to some of that type's fields (`set(attrs: Partial<PageAttrs>)`), the rest kept. Its name is the
 * type it changes; a shape of its own would restate each field.
 */
function isPatch(node: ts.TypeReferenceNode, ref: { name: string; args: readonly ts.TypeNode[] }): boolean {
  const [of] = ref.args;
  if (ref.name !== "Partial" || !of || !ts.isTypeReferenceNode(of) || derivedOf(of)) return false;
  let at: ts.Node = node.parent;
  if (ts.isUnionTypeNode(at) && at.types.every((t) => t === node || t.kind === ts.SyntaxKind.UndefinedKeyword)) at = at.parent;
  return ts.isParameter(at);
}

/** Whether a node is within a derived type, which reports it as one. */
const inDerived = (node: ts.Node): boolean =>
  !ts.isSourceFile(node.parent) && (!!derivedOf(node.parent) || (!referenceOf(node.parent) && inDerived(node.parent)));

/**
 * Each type an API snapshot of another package than core names in a way that says how it was built:
 * a core namespace member that isn't a contract (`CONTRACTS`), or one of TypeScript's derived types
 * (`Pick<Options, "kinds">`, `Partial<Pick<Attrs, "title">>`) of anything but a component's props
 * or as a change to a named type (`isPatch`). A shape a signature takes or gives has a name of its own.
 */
export function borrowedHelpers(text: string): { line: number; name: string }[] {
  const source = parse("api.d.ts", text);
  const found: { line: number; name: string }[] = [];
  walk(source, (node) => {
    if (ts.isTypeReferenceNode(node) && ts.isQualifiedName(node.typeName) && ts.isIdentifier(node.typeName.left) && node.typeName.left.text in CONTRACTS) {
      if (!CONTRACTS[node.typeName.left.text]?.includes(node.typeName.right.text)) found.push({ line: lineOf(source, node), name: node.typeName.getText() });
      return;
    }
    const ref = derivedOf(node);
    if (!ref || inDerived(node) || (ref.args[0] && isProps(ref.args[0])) || (ts.isTypeReferenceNode(node) && isPatch(node, ref))) return;
    found.push({ line: lineOf(source, node), name: node.getText().replace(/\s+/g, " ") });
  });
  return found;
}

/** Entries that aren't a feature, by their last segment, each with why. */
export const ENTRY_KINDS: Readonly<Record<string, string>> = {
  react: "a feature's React parts and hooks",
  binding: "core's API for code that binds a view to a state or a replica",
  serialize: "core's HTML and text writers",
  utils: "React helpers the parts share, apart from the editor's API",
  tokens: "the look's token table",
  "tokens.stylex": "the token table for StyleX",
  rules: "Markdown's rule types, for a feature's own rules",
  languages: "the grammars code highlighting loads",
  format: "the date formatting a date picker of an app's own needs",
};

/** The values (not types) each entry of an API snapshot exports, by its `// ./subpath` line. */
function valuesByEntry(snapshot: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const section of snapshot.split(/^(?=\/\/ \.)/m)) {
    const entry = /^\/\/ (\S+)/.exec(section)?.[1];
    if (!entry) continue;
    const names: string[] = [];
    for (const statement of parse("api.d.ts", section).statements)
      if (ts.isExportDeclaration(statement) && !statement.isTypeOnly && statement.exportClause && ts.isNamedExports(statement.exportClause))
        for (const element of statement.exportClause.elements) if (!element.isTypeOnly) names.push(element.name.text);
    out.set(entry, names);
  }
  return out;
}

const isAsset = (subpath: string) => subpath === "." || subpath.endsWith(".json") || subpath.endsWith(".css") || subpath.includes("*");
const camelSegment = (segment: string) => segment.replace(/-(\w)/g, (_, c: string) => c.toUpperCase()).toLowerCase();

/**
 * Each published entry of a package that isn't one of its features: one not in its API snapshot, one
 * with nothing public (every export `@internal`, which a helper's place is), or one that exports no
 * value named for it (`./block-json` has `blockJSON`) and isn't one of `ENTRY_KINDS`.
 */
export function entryProblems(manifest: { name: string; exports?: Record<string, unknown> }, snapshot: string | null): string[] {
  const values = snapshot === null ? new Map<string, string[]>() : valuesByEntry(snapshot);
  const problems: string[] = [];
  for (const subpath of Object.keys(manifest.exports ?? {})) {
    if (isAsset(subpath)) continue;
    const names = values.get(subpath);
    const at = `${manifest.name}${subpath.slice(1)}`;
    const segment = subpath.split("/").pop() ?? "";
    const stems = [camelSegment(segment), camelSegment(segment).replace(/s$/, "")];
    if (!names) problems.push(`${at}: not in the API snapshot`);
    else if (names.length === 0) problems.push(`${at}: nothing public; move its helpers to the internal exports of the package that owns them`);
    else if (!(segment in ENTRY_KINDS) && !names.some((name) => stems.some((stem) => name.toLowerCase().startsWith(stem))))
      problems.push(
        `${at}: exports no feature named for it (${names.slice(0, 4).join(", ")}…); name the entry for its feature, or add its kind to ENTRY_KINDS with a reason`,
      );
  }
  return problems;
}
