// Every phrase the packages and the registry's components translate, read from their sources: the
// English text given to `phrase(state, …)`, `say(…)` (`usePhrase()`) and `usePhrase()(…)`, and each
// block type's title and description, which the `/` menu and Turn into show through `phrase`. A
// phrase passed through a variable is found where that variable is set in the same file: a constant,
// a parameter's default, a record of labels, or the `label` (or `title`, `name`…) of the file's objects.
// One translated in another file, such as the `/` menu's group headings, is tagged `@phrases` where it is set.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("../../..", import.meta.url));

/** The source files: each package's `src`, and the registry's components (not the recipes' blocks). */
function sources(): string[] {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return entry.name === "test" || entry.name === "blocks" ? [] : walk(path);
      return /\.tsx?$/.test(entry.name) && !/\.(test|d)\.tsx?$/.test(entry.name) ? [path] : [];
    });
  const packages = readdirSync(join(root, "packages"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      try {
        return walk(join(root, "packages", entry.name, "src"));
      } catch {
        return []; // a package without sources, such as the repo's tests
      }
    });
  return [...packages, ...walk(join(root, "apps/demo/registry"))];
}

/** Where a file's phrases come from, as you install it: a package name, or a registry item. */
function owner(file: string): string {
  const path = relative(root, file);
  const pkg = /^packages\/([^/]+)\//.exec(path)?.[1];
  if (pkg) return `@editor-components/${pkg}`;
  return `@editor/${path.replace(/^apps\/demo\/registry\//, "").replace(/\.tsx?$/, "")}`;
}

/** A string literal's text, or a template's with each `${…}` as `…`, a value filled in. */
function text(node: ts.Node): string | null {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) return node.head.text + node.templateSpans.map((span) => `…${span.literal.text}`).join("");
  return null;
}

/** Every declaration in a file of a name, as its initializer: `const X = …`, `x = "…"` as a default. */
function initializers(source: ts.SourceFile, name: string): ts.Expression[] {
  const found: ts.Expression[] = [];
  const visit = (node: ts.Node) => {
    if ((ts.isVariableDeclaration(node) || ts.isParameter(node) || ts.isBindingElement(node)) && node.initializer && node.name.getText(source) === name)
      found.push(node.initializer);
    if (ts.isBindingElement(node) && node.initializer && node.propertyName?.getText(source) === name) found.push(node.initializer);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** The file's functions by name: `function f() {}`, `const f = () => …`. */
function functionsNamed(source: ts.SourceFile, name: string): ts.SignatureDeclaration[] {
  const found: ts.SignatureDeclaration[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) found.push(node);
    if (
      ts.isVariableDeclaration(node) &&
      node.name.getText(source) === name &&
      node.initializer &&
      (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))
    )
      found.push(node.initializer);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** A parameter's values, where it has no default: what each call in the file passes the function it belongs to. */
function argumentsFor(source: ts.SourceFile, parameter: string): ts.Expression[] {
  const found: ts.Expression[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isParameter(node) && !node.initializer && node.name.getText(source) === parameter) {
      const fn = node.parent;
      const index = fn.parameters.indexOf(node);
      const name = ts.isFunctionDeclaration(fn) ? fn.name?.text : ts.isVariableDeclaration(fn.parent) ? fn.parent.name.getText(source) : undefined;
      const calls = (call: ts.Node) => {
        if (ts.isCallExpression(call) && ts.isIdentifier(call.expression) && call.expression.text === name && call.arguments[index])
          found.push(call.arguments[index]);
        ts.forEachChild(call, calls);
      };
      if (name) calls(source);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** What a function of the file's returns: its body's value, or each `return`'s. */
function returnsOf(source: ts.SourceFile, name: string): ts.Expression[] {
  return functionsNamed(source, name).flatMap((fn) => {
    const body = "body" in fn ? fn.body : undefined;
    if (!body) return [];
    if (!ts.isBlock(body)) return [body as ts.Expression];
    const found: ts.Expression[] = [];
    const visit = (node: ts.Node) => {
      if (ts.isReturnStatement(node) && node.expression) found.push(node.expression);
      if (!ts.isFunctionLike(node)) ts.forEachChild(node, visit);
    };
    ts.forEachChild(body, visit);
    return found;
  });
}

/** Every string a property of this name is given in a file's object literals. */
function propertyValues(source: ts.SourceFile, name: string): string[] {
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isPropertyAssignment(node) && node.name.getText(source) === name) {
      const value = text(node.initializer);
      if (value !== null) found.push(value);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** The English an argument can be: its literals, through conditionals, `??`, records and variables. */
function phrasesOf(node: ts.Expression, source: ts.SourceFile, seen = new Set<string>()): string[] {
  const literal = text(node);
  if (literal !== null) return [literal];
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node)) return phrasesOf(node.expression, source, seen);
  if (ts.isConditionalExpression(node)) return [...phrasesOf(node.whenTrue, source, seen), ...phrasesOf(node.whenFalse, source, seen)];
  if (ts.isBinaryExpression(node) && [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(node.operatorToken.kind))
    return [...phrasesOf(node.left, source, seen), ...phrasesOf(node.right, source, seen)];
  if (ts.isObjectLiteralExpression(node)) return node.properties.flatMap((p) => (ts.isPropertyAssignment(p) ? phrasesOf(p.initializer, source, seen) : []));
  if (ts.isArrayLiteralExpression(node)) return node.elements.flatMap((e) => phrasesOf(e, source, seen));
  // `LABELS[key]`: the record's values.
  if (ts.isElementAccessExpression(node)) return phrasesOf(node.expression, source, seen);
  if (ts.isIdentifier(node)) {
    if (seen.has(node.text)) return [];
    seen.add(node.text);
    return [...initializers(source, node.text), ...argumentsFor(source, node.text)].flatMap((init) => phrasesOf(init, source, seen));
  }
  // `labelOf(type)`, a function of the file's: what it returns.
  if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
    const name = node.expression.text;
    if (seen.has(`${name}()`)) return [];
    seen.add(`${name}()`);
    return returnsOf(source, name).flatMap((value) => phrasesOf(value, source, seen));
  }
  // `option.label`: what the file's objects give `label`.
  if (ts.isPropertyAccessExpression(node)) return propertyValues(source, node.name.text);
  return [];
}

/** The argument that is the English, if `call` translates: `phrase(state, english)`, `say(english)`. */
function englishArgument(call: ts.CallExpression, source: ts.SourceFile): ts.Expression | undefined {
  const callee = call.expression;
  const name = ts.isIdentifier(callee) ? callee.text : ts.isCallExpression(callee) && callee.expression.getText(source) === "usePhrase" ? "say" : null;
  if (name === "phrase") return call.arguments[1];
  if (name !== "say") return undefined;
  // `say` is `phrase` bound to a state in a few files: `say(view.state, english)`.
  const [first, second] = call.arguments;
  return first && second && /state$/i.test(first.getText(source)) ? second : first;
}

/** Each phrase, and where it comes from, sorted. */
export function phraseRows(): string[][] {
  const owners = new Map<string, Set<string>>();
  const add = (english: string, from: string) => {
    if (!/[A-Za-z]/.test(english)) return;
    let set = owners.get(english);
    if (!set) owners.set(english, (set = new Set()));
    set.add(from);
  };
  for (const file of sources()) {
    const code = readFileSync(file, "utf8");
    if (!/\b(phrase|say|usePhrase)\(|blockType\.of/.test(code)) continue;
    const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const from = owner(file);
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node)) {
        const english = englishArgument(node, source);
        if (english) for (const phrase of phrasesOf(english, source)) add(phrase, from);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    // Values tagged `@phrases`, translated where another file shows them.
    const tagged = (node: ts.Node) => {
      if (ts.getJSDocTags(node).some((tag) => tag.tagName.text === "phrases") && "initializer" in node && node.initializer)
        for (const phrase of phrasesOf(node.initializer as ts.Expression, source)) add(phrase, from);
      ts.forEachChild(node, tagged);
    };
    tagged(source);
    // Block types: the title and description of each, which `blockChoices` translates.
    if (code.includes("blockType")) for (const name of ["title", "description"]) for (const phrase of propertyValues(source, name)) add(phrase, from);
  }
  const code = (value: string) => `\`${value.replace(/`/g, "'")}\``;
  return [...owners].sort(([a], [b]) => a.localeCompare(b, "en")).map(([english, from]) => [code(english), [...from].sort().map(code).join(", ")]);
}
