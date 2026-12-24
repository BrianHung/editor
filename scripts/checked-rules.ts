// The code lints that need types: what a function given a transaction does with it, where a facet's
// `combine` keeps one input, and the paths that rewrite a transaction only in a view. Each reads
// the TypeScript checker, not the syntax: a type named through an alias, a helper imported from
// another file and a method called on a value whose type is `EditorView` are all what they are,
// however they are spelled. scripts/check-api.mjs runs them over every package's sources, and
// test/checks.test.ts holds each to the violations it must fail.
import { dirname, join } from "node:path";
import ts from "typescript";

export interface Found {
  line: number;
  code: string;
}

/**
 * A program over `rootNames` (every package's sources by default), with `extra` files (absolute
 * path → text) beside them, resolved as the packages resolve each other: by their sources.
 */
export function packagesProgram(root: string, { rootNames, extra = new Map() }: { rootNames?: readonly string[]; extra?: ReadonlyMap<string, string> } = {}) {
  const host: ts.ParseConfigFileHost = { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} };
  const config = ts.getParsedCommandLineOfConfigFile(join(root, "tsconfig.packages.json"), { noEmit: true }, host);
  if (!config) throw new Error("packagesProgram: tsconfig.packages.json doesn't parse");
  const compiler = ts.createCompilerHost(config.options, true);
  const { getSourceFile, fileExists, readFile } = compiler;
  compiler.getSourceFile = (name, version, ...rest) => {
    const text = extra.get(name);
    return text === undefined ? getSourceFile(name, version, ...rest) : ts.createSourceFile(name, text, version, true);
  };
  compiler.fileExists = (name) => extra.has(name) || fileExists(name);
  const folders = new Set([...extra.keys()].map((name) => dirname(name)));
  const { directoryExists } = compiler;
  compiler.directoryExists = (name) => folders.has(name) || (directoryExists?.(name) ?? ts.sys.directoryExists(name));
  compiler.readFile = (name) => extra.get(name) ?? readFile(name);
  const names = rootNames ?? config.fileNames.filter((name) => /\/packages\/[^/]+\/src\//.test(name));
  return ts.createProgram({ rootNames: [...names, ...extra.keys()], options: config.options, host: compiler });
}

const relativeTo = (node: ts.Node) => {
  const file = node.getSourceFile().fileName.replaceAll("\\", "/");
  return `${file.slice(file.lastIndexOf("/packages/") + 1)}:${lineOf(node)}`;
};
const lineOf = (node: ts.Node) => node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line + 1;
const snippet = (node: ts.Node) => node.getText().replace(/\s+/g, " ").slice(0, 80);

function walk(node: ts.Node, visit: (node: ts.Node) => void) {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
}

const unwrap = (node: ts.Expression): ts.Expression =>
  ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isNonNullExpression(node)
    ? unwrap(node.expression)
    : node;

/** Whether `declaration` is in a module of `pkg` (a package of this repository's, or one of node_modules). */
const declaredIn = (declaration: ts.Declaration | undefined, pkg: RegExp) =>
  !!declaration && pkg.test(declaration.getSourceFile().fileName.replaceAll("\\", "/"));

const PROSEMIRROR = /\/node_modules\/prosemirror-(?:state|transform|view)\//;
const CORE = /\/packages\/core\/src\//;

/** The class or interface `type` is an instance of, by name and the module that declares it; each member of a union counts. */
function isA(type: ts.Type, names: ReadonlySet<string>, pkg: RegExp): boolean {
  if (type.isUnion()) return type.types.some((member) => isA(member, names, pkg));
  const symbol = type.getSymbol() ?? type.aliasSymbol;
  return !!symbol && names.has(symbol.name) && (symbol.declarations ?? []).some((d) => declaredIn(d, pkg));
}

const TRANSACTION = new Set(["Transaction", "Transform"]);

/** The rules' reading of types, with the program's checker. */
class Types {
  readonly checker: ts.TypeChecker;
  constructor(checker: ts.TypeChecker) {
    this.checker = checker;
  }
  isTransaction = (type: ts.Type) => isA(type, TRANSACTION, PROSEMIRROR);
  isEditorView = (type: ts.Type) => isA(type, new Set(["EditorView"]), PROSEMIRROR);
  /** The element type of an array or a tuple type, or null. */
  elementOf(type: ts.Type): ts.Type | null {
    const checker = this.checker;
    if (checker.isArrayType(type) || checker.isTupleType(type)) return checker.getTypeArguments(type as ts.TypeReference)[0] ?? null;
    return null;
  }
  /** Whether `type` holds transactions: one, or a list of them. */
  holdsTransactions = (type: ts.Type): boolean => {
    const element = this.elementOf(type);
    return this.isTransaction(type) || (!!element && this.isTransaction(element));
  };
  /** Whether a value of `type` can be changed in place: a transaction, a list, a mapping, or a value of no known type. */
  isMutable = (type: ts.Type): boolean =>
    !!(type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) ||
    this.holdsTransactions(type) ||
    !!this.elementOf(type) ||
    isA(type, new Set(["Mapping"]), PROSEMIRROR);
  /** The symbol a name refers to, through an import or an export to the declaration. */
  symbolOf(node: ts.Node): ts.Symbol | undefined {
    const symbol =
      ts.isShorthandPropertyAssignment(node.parent) && node.parent.name === node
        ? this.checker.getShorthandAssignmentValueSymbol(node.parent)
        : this.checker.getSymbolAtLocation(node);
    return symbol && symbol.flags & ts.SymbolFlags.Alias ? this.checker.getAliasedSymbol(symbol) : symbol;
  }
  /** The function `value` runs: itself, or the one a name binds, in this file or another. */
  functionOf(value: ts.Expression): ts.SignatureDeclaration | null {
    const at = unwrap(value);
    if (ts.isArrowFunction(at) || ts.isFunctionExpression(at)) return at;
    const declaration = this.symbolOf(at)?.valueDeclaration;
    if (!declaration) return null;
    if (ts.isFunctionDeclaration(declaration) || ts.isMethodDeclaration(declaration)) return declaration;
    if (ts.isShorthandPropertyAssignment(declaration)) {
      const bound = this.checker.getShorthandAssignmentValueSymbol(declaration)?.valueDeclaration;
      if (bound && ts.isFunctionDeclaration(bound)) return bound;
      if (bound && ts.isVariableDeclaration(bound) && bound.initializer) return this.functionOf(bound.initializer);
    }
    if (ts.isVariableDeclaration(declaration) && declaration.initializer) {
      const init = unwrap(declaration.initializer);
      if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) return init;
    }
    return null;
  }
  /** Whether `node` is a call of core's `Facet.define`, however `Facet` was imported. */
  isFacetDefine(node: ts.Node): node is ts.CallExpression {
    if (!ts.isCallExpression(node)) return false;
    const declaration = this.checker.getResolvedSignature(node)?.declaration;
    return !!declaration && ts.isMethodDeclaration(declaration) && declaration.name.getText() === "define" && isFacetClass(declaration.parent);
  }
  /** The input type of the facet `node` is (a `Facet<I, O>`), or null. */
  facetInput(node: ts.Expression): ts.Type | null {
    const type = this.checker.getTypeAtLocation(node);
    if (!isA(type, new Set(["Facet"]), CORE)) return null;
    const of = type.getProperty("of");
    const signature = of && this.checker.getTypeOfSymbolAtLocation(of, node).getCallSignatures()[0];
    const param = signature?.getParameters()[0];
    return param ? this.checker.getTypeOfSymbolAtLocation(param, node) : null;
  }
}

const isFacetClass = (node: ts.Node) => ts.isClassDeclaration(node) && node.name?.text === "Facet" && declaredIn(node, CORE);

/**
 * What a function given a transaction is for, by its type: `rewrite` returns a transaction (made
 * from the one given, which it leaves as it is), `change` returns nothing (a correction, made to
 * change it), and `answer` returns what it read.
 */
type Role = "rewrite" | "change" | "answer";

function roleOf(types: Types, signature: ts.Signature): Role {
  const returned = signature.getReturnType();
  if (types.isTransaction(returned)) return "rewrite";
  return returned.flags & ts.TypeFlags.Void ? "change" : "answer";
}

/** The positions of a signature's parameters that hold transactions. */
const transactionParams = (types: Types, signature: ts.Signature, at: ts.Node) =>
  signature.getParameters().flatMap((p, i) => (types.holdsTransactions(types.checker.getTypeOfSymbolAtLocation(p, at)) ? [i] : []));

/** What a call that hands a transaction on does to it, inside the function it calls: the reason it is a change. */
const reasons = new WeakMap<ts.Node, ts.Node>();

/** Where a change found at `node` is, followed into the functions it was handed to. */
export function innermost(node: ts.Node): ts.Node {
  const inner = reasons.get(node);
  return inner ? innermost(inner) : node;
}

/** The methods of a transaction that read it; each other changes it. */
const READS_TRANSACTION = new Set(["getMeta"]);
/** The methods that change an array, a mapping, a set or a map they are called on. */
const CHANGES_LIST = new Set(["push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin"]);
const CHANGES_MAPPING = new Set(["appendMap", "appendMapping", "appendMappingInverted", "setMirror"]);
/** The methods of an array that hand its elements to a callback, which is then read for what it does with them. */
const VISITS = new Set(["forEach", "map", "flatMap", "filter", "find", "findLast", "findIndex", "some", "every", "reduce", "reduceRight"]);
/** Functions of other libraries that read the arguments they are given, at these positions. */
const READ_BY: Readonly<Record<string, readonly number[] | "all">> = {
  // prosemirror-suggest-changes' record of a transaction, made on one of its own.
  transformToSuggestionTransaction: [0],
  // prosemirror-history's: whether a transaction is its undo or redo.
  isHistoryTransaction: [0],
  // A set or a map records a value; it doesn't change it.
  add: "all",
  has: "all",
  get: "all",
  set: "all",
  delete: "all",
  includes: "all",
  indexOf: "all",
  is: "all",
  log: "all",
  warn: "all",
};

/**
 * Where `fn` changes what its parameter at `index` holds (a transaction, or a list of them): calls
 * a transaction's method but `getMeta`, changes a list or mapping of one, assigns to one, takes a
 * method off one, or lets one escape into an object or array a callee could change. A function it
 * hands one to is read in turn, in any file; one of a library must be known to read it. Null when
 * it only reads it.
 */
function changeOf(types: Types, fn: ts.SignatureDeclaration, index: number, seen = new Set<string>()): ts.Node | null {
  const param = fn.parameters[index];
  const body = "body" in fn ? fn.body : undefined;
  if (!param || !body) return null;
  const key = `${fn.getSourceFile().fileName}:${fn.pos}:${index}`;
  if (seen.has(key)) return null;
  seen.add(key);
  const { checker } = types;
  const held = new Set<ts.Symbol>();
  const hold = (name: ts.BindingName) => {
    if (ts.isIdentifier(name)) {
      const symbol = checker.getSymbolAtLocation(name);
      if (symbol) held.add(symbol);
    } else for (const element of name.elements) if (ts.isBindingElement(element)) hold(element.name);
  };
  hold(param.name);

  /** What a use of `expr`, a value the parameter holds, does to it, given where it is. */
  const effectOf = (expr: ts.Expression): ts.Node | null => {
    // A document, a selection or a step can't be changed: what is done with one is a read.
    if (!types.isMutable(checker.getTypeAtLocation(expr))) return null;
    let node: ts.Node = expr;
    // Up through what passes the value on as it is.
    while (
      ts.isParenthesizedExpression(node.parent) ||
      ts.isAsExpression(node.parent) ||
      ts.isNonNullExpression(node.parent) ||
      ts.isSatisfiesExpression(node.parent) ||
      (ts.isConditionalExpression(node.parent) && node.parent.condition !== node) ||
      (ts.isBinaryExpression(node.parent) && /^(?:\?\?|\|\|)$/.test(node.parent.operatorToken.getText()) && node.parent.right === node)
    )
      node = node.parent;
    const parent = node.parent;
    if (ts.isPropertyAccessExpression(parent) && parent.expression === node) {
      const member = parent.name.text;
      const owner = checker.getTypeAtLocation(node);
      const called = ts.isCallExpression(parent.parent) && parent.parent.expression === parent;
      if (isAssignedTo(parent)) return parent.parent;
      if (!called) return effectOf(parent);
      const call = parent.parent as ts.CallExpression;
      if (isOpaque(owner) || types.isTransaction(owner)) return READS_TRANSACTION.has(member) ? null : call;
      if (types.elementOf(owner)) {
        if (CHANGES_LIST.has(member)) return call;
        const visitor = call.arguments[0];
        const element = types.elementOf(owner);
        if (VISITS.has(member) && visitor && element && types.holdsTransactions(element)) {
          const callback = types.functionOf(visitor);
          const at = member.startsWith("reduce") ? 1 : 0;
          return callback ? changeOf(types, callback, at, seen) : call;
        }
        // An element taken out (`trs.at(0)`, `trs.find(…)`) is read where it goes.
        return types.holdsTransactions(checker.getTypeAtLocation(call)) ? effectOf(call) : null;
      }
      if (isA(owner, new Set(["Mapping"]), PROSEMIRROR)) return CHANGES_MAPPING.has(member) ? call : null;
      return null;
    }
    if (ts.isElementAccessExpression(parent) && parent.expression === node) return isAssignedTo(parent) ? parent.parent : effectOf(parent);
    if (isAssignedTo(node)) return parent;
    if (ts.isVariableDeclaration(parent) && parent.initializer === node) {
      if (ts.isObjectBindingPattern(parent.name))
        for (const element of parent.name.elements) {
          const taken = checker.getTypeAtLocation(element);
          // A method taken off a transaction changes it however it is called.
          if (taken.getCallSignatures().length && types.isTransaction(checker.getTypeAtLocation(node))) return element;
        }
      hold(parent.name);
      return null;
    }
    if (ts.isForOfStatement(parent) && parent.expression === node) {
      const declared = parent.initializer;
      if (ts.isVariableDeclarationList(declared)) for (const d of declared.declarations) hold(d.name);
      return null;
    }
    if ((ts.isCallExpression(parent) || ts.isNewExpression(parent)) && parent.arguments?.includes(node as ts.Expression)) {
      // A list or mapping of a transaction's own, handed on, is read: only a transaction is followed.
      if (!types.holdsTransactions(checker.getTypeAtLocation(node)) && !isOpaque(checker.getTypeAtLocation(node))) return null;
      return handedTo(parent, parent.arguments.indexOf(node as ts.Expression));
    }
    // A list made of it is followed as a list: into a function it is handed to, or a callback visiting it.
    if (ts.isArrayLiteralExpression(parent)) return effectOf(parent);
    // A transaction into an object, or spread: whatever is given that can change it.
    if (
      (ts.isShorthandPropertyAssignment(parent) ||
        (ts.isPropertyAssignment(parent) && parent.initializer === node) ||
        ts.isSpreadElement(parent) ||
        ts.isSpreadAssignment(parent)) &&
      types.holdsTransactions(checker.getTypeAtLocation(node))
    )
      return parent;
    return null;
  };
  const handedTo = (call: ts.CallExpression | ts.NewExpression, at: number): ts.Node | null => {
    if (ts.isNewExpression(call)) return call;
    // Another plugin's judge, called as one (`spec.appendTransaction.call(this, trs, …)`), is held to the same contract.
    if (ts.isPropertyAccessExpression(call.expression) && /^(?:call|apply)$/.test(call.expression.name.text)) {
      let member: ts.Node | undefined = checker.getNonNullableType(checker.getTypeAtLocation(call.expression.expression)).getSymbol()?.declarations?.[0];
      while (member && !ts.isPropertySignature(member) && !ts.isMethodSignature(member) && !ts.isSourceFile(member)) member = member.parent;
      const owner = member?.parent;
      if (
        member &&
        owner &&
        ts.isInterfaceDeclaration(owner) &&
        declaredIn(owner, PROSEMIRROR) &&
        JUDGES[owner.name.text]?.has((member as ts.PropertySignature).name.getText())
      )
        return null;
    }
    const signature = checker.getResolvedSignature(call);
    const declaration = signature?.declaration;
    const name = ts.isPropertyAccessExpression(call.expression) ? call.expression.name.text : unwrap(call.expression).getText();
    const reads = READ_BY[name];
    if (reads === "all" || reads?.includes(at)) return null;
    if (!declaration || ts.isJSDocSignature(declaration)) return call;
    // A parameter typed as a function: read for what its type says it does.
    if (ts.isFunctionTypeNode(declaration) || ts.isCallSignatureDeclaration(declaration))
      return signature && roleOf(types, signature) === "answer" ? null : call;
    if (declaration.getSourceFile().isDeclarationFile) return call;
    const inner = changeOf(types, declaration, at, seen);
    if (inner) reasons.set(call, inner);
    return inner ? call : null;
  };
  let found: ts.Node | null = null;
  walk(body, (node) => {
    if (found || !ts.isIdentifier(node) || node === param.name) return;
    const parent = node.parent;
    // `{ tr }` names the property and the value both: the value is the one held.
    const symbol = ts.isShorthandPropertyAssignment(parent) ? checker.getShorthandAssignmentValueSymbol(parent) : checker.getSymbolAtLocation(node);
    if (!symbol || !held.has(symbol)) return;
    if (ts.isBindingElement(parent) || (ts.isVariableDeclaration(parent) && parent.name === node)) return;
    if ((ts.isPropertyAccessExpression(parent) || ts.isPropertyAssignment(parent)) && parent.name === node) return;
    found = effectOf(node);
  });
  seen.delete(key);
  return found;
}

const isOpaque = (type: ts.Type) => !!(type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown));

function isAssignedTo(node: ts.Node): boolean {
  const parent = node.parent;
  if (ts.isBinaryExpression(parent))
    return parent.left === node && parent.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && parent.operatorToken.kind <= ts.SyntaxKind.LastAssignment;
  const steps = (op: ts.SyntaxKind) => op === ts.SyntaxKind.PlusPlusToken || op === ts.SyntaxKind.MinusMinusToken;
  return ts.isDeleteExpression(parent) || ((ts.isPrefixUnaryExpression(parent) || ts.isPostfixUnaryExpression(parent)) && steps(parent.operator));
}

/** The members of a plugin's spec given transactions it must leave as they are, by the interface that declares them. */
const JUDGES: Readonly<Record<string, ReadonlySet<string>>> = {
  PluginSpec: new Set(["filterTransaction", "appendTransaction"]),
  StateField: new Set(["apply"]),
};

/** The files that bind a view to a state, where a view's `dispatchTransaction` is given. */
const BINDINGS = [/\/packages\/core\/src\//, /\/packages\/react\/src\/root\//, /\/packages\/test-utils\/src\//];

/**
 * Each place in `file` that changes a transaction it was given to judge, or rewrites one where only
 * a view would:
 * - a plugin's `filterTransaction`, `appendTransaction` (the transactions applied) or a state
 *   field's `apply`, and each input of a facet given a transaction that answers about it, that
 *   changes it. A judge answers, in `state.apply` as in a view, and leaves the transaction as it
 *   is; a change it needs is a correction (core's `correction`) or an appended transaction. An
 *   input of core's `rewrite` makes another transaction, so it is held to the same;
 * - a facet whose input rewrites a transaction, outside core;
 * - a view's dispatch replaced: `view.dispatch` assigned, or a `dispatchTransaction` given to a
 *   view outside the bindings (core's `dispatchTransaction`, `Editor.Root`'s, the test editor's).
 */
export function transactionChanges(program: ts.Program, file: string): Found[] {
  const source = program.getSourceFile(file);
  if (!source) throw new Error(`transactionChanges: ${file} isn't in the program`);
  const types = new Types(program.getTypeChecker());
  const { checker } = types;
  const found: Found[] = [];
  const add = (at: ts.Node, code: string) => found.push({ line: lineOf(at), code });
  const judge = (at: ts.Node, value: ts.Expression | ts.SignatureDeclaration, indices: readonly number[], what: string) => {
    const fn = ts.isFunctionLike(value) ? value : types.functionOf(value);
    if (!fn) return add(at, `${what}: \`${snippet(at)}\` can't be read; give it a function`);
    for (const index of indices) {
      const change = changeOf(types, fn, index);
      if (!change) continue;
      const inner = innermost(change);
      add(change, `${what}: ${snippet(change)}${inner === change ? "" : `, which does ${snippet(inner)} (${relativeTo(inner)})`}`);
    }
  };
  const binding = BINDINGS.some((pattern) => pattern.test(file.replaceAll("\\", "/")));
  walk(source, (node) => {
    // A plugin's members, by the interface their object literal is typed by.
    if (
      (ts.isMethodDeclaration(node) || ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) &&
      ts.isObjectLiteralExpression(node.parent)
    ) {
      const name = node.name.getText();
      const property = checker.getContextualType(node.parent)?.getProperty(name);
      const owner = property?.declarations?.[0]?.parent;
      const interfaceName = owner && ts.isInterfaceDeclaration(owner) && declaredIn(owner, PROSEMIRROR) ? owner.name.text : "";
      if (JUDGES[interfaceName]?.has(name)) {
        const value = ts.isMethodDeclaration(node) ? node : ts.isPropertyAssignment(node) ? node.initializer : node.name;
        judge(node, value, [0], name);
      }
      if (name === "dispatchTransaction" && !binding && interfaceName.endsWith("EditorProps"))
        add(node, "dispatchTransaction: a view's own dispatch, which a bare state doesn't run; make it a correction");
    }
    if (ts.isJsxAttribute(node) && node.name.getText() === "dispatchTransaction" && !binding)
      add(node, "dispatchTransaction: a view's own dispatch, which a bare state doesn't run; make it a correction");
    // `view.dispatch = …`
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      const left = unwrap(node.left);
      // A method of the view's: its data (`view.dragging`) is ProseMirror's to set.
      if (
        (ts.isPropertyAccessExpression(left) || ts.isElementAccessExpression(left)) &&
        types.isEditorView(checker.getTypeAtLocation(left.expression)) &&
        checker.getTypeAtLocation(left).getCallSignatures().length > 0
      )
        add(node, `${snippet(left)} replaced: a view's own path, which a bare state doesn't run; make it a correction`);
    }
    if (types.isFacetDefine(node) && !CORE.test(file.replaceAll("\\", "/"))) {
      const input = types.facetInput(node);
      const signature = input?.getCallSignatures()[0];
      if (signature && transactionParams(types, signature, node).length && roleOf(types, signature) === "rewrite")
        add(node, "a facet that rewrites a transaction, which only a view would run; make it a correction");
    }
    // An input of a facet given a transaction.
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "of" && node.arguments[0]) {
      const input = types.facetInput(node.expression.expression);
      const signature = input?.getCallSignatures()[0];
      const indices = signature ? transactionParams(types, signature, node) : [];
      if (signature && indices.length && roleOf(types, signature) !== "change")
        judge(node, node.arguments[0], indices, `${node.expression.expression.getText()}.of`);
    }
  });
  return found.sort((a, b) => a.line - b.line);
}

/**
 * Each view `update` in `file`, a plugin view's or a node view's, that dispatches to the view as it
 * runs: directly, or through a function of the repository's it calls (a callback it makes, such
 * as a timer's, runs later and is left alone). The view runs `update` once a state is applied, so
 * such a dispatch answers a change that already happened, and every listener heard it first: the
 * compensating dispatch. Decide in the transaction instead: a change listener's `cancel()`
 * (`changeListener`), a correction, or an appended transaction.
 */
export function updateDispatches(program: ts.Program, file: string): Found[] {
  const source = program.getSourceFile(file);
  if (!source) throw new Error(`updateDispatches: ${file} isn't in the program`);
  const types = new Types(program.getTypeChecker());
  const { checker } = types;
  const found: Found[] = [];
  /** A call in `fn`'s own body (not a function within it) that reaches the view's dispatch. */
  const dispatchIn = (fn: ts.Node, seen: Set<ts.Node>): ts.Node | null => {
    if (seen.has(fn)) return null;
    seen.add(fn);
    let at: ts.Node | null = null;
    const visit = (node: ts.Node) => {
      if (at || (node !== fn && ts.isFunctionLike(node))) return;
      if (ts.isCallExpression(node)) {
        const callee = unwrap(node.expression);
        if (ts.isPropertyAccessExpression(callee) && callee.name.text === "dispatch" && types.isEditorView(checker.getTypeAtLocation(callee.expression)))
          at = node;
        else {
          const declaration = checker.getResolvedSignature(node)?.declaration;
          if (declaration && !ts.isJSDocSignature(declaration) && !declaration.getSourceFile().isDeclarationFile && "body" in declaration && declaration.body)
            if (dispatchIn(declaration, seen)) at = node;
        }
      }
      if (!at) ts.forEachChild(node, visit);
    };
    ts.forEachChild(fn, visit);
    return at;
  };
  walk(source, (node) => {
    const isUpdate =
      (ts.isMethodDeclaration(node) && node.name.getText() === "update") ||
      (ts.isPropertyAssignment(node) && node.name.getText() === "update" && ts.isFunctionLike(unwrap(node.initializer)));
    if (!isUpdate || !(ts.isClassLike(node.parent) || ts.isObjectLiteralExpression(node.parent))) return;
    const fn = ts.isMethodDeclaration(node) ? node : unwrap((node as ts.PropertyAssignment).initializer);
    const dispatch = dispatchIn(fn, new Set());
    if (dispatch)
      found.push({
        line: lineOf(dispatch),
        code: `${snippet(dispatch)}: a view's update dispatching to undo or answer what was just applied; decide in the transaction (changeListener, a correction or an appended transaction)`,
      });
  });
  return found;
}

/** Whether `fn`, a facet's `combine`, gives back one of its inputs, or merges them so a later one overwrites an earlier. */
function keepsOneInput(types: Types, fn: ts.SignatureDeclaration): ts.Node | null {
  const param = fn.parameters[0];
  const body = "body" in fn ? fn.body : undefined;
  if (!param || !body) return null;
  const { checker } = types;
  const inputs = new Set<ts.Symbol>();
  const elements = new Set<ts.Symbol>();
  const symbolOf = (node: ts.Node) => checker.getSymbolAtLocation(node);
  const bindAll = (name: ts.BindingName, into: Set<ts.Symbol>) => {
    if (ts.isIdentifier(name)) {
      const symbol = symbolOf(name);
      if (symbol) into.add(symbol);
    } else
      for (const element of name.elements)
        if (ts.isBindingElement(element) && !element.dotDotDotToken) bindAll(element.name, ts.isArrayBindingPattern(name) ? elements : into);
  };
  if (ts.isIdentifier(param.name)) bindAll(param.name, inputs);
  else bindAll(param.name, elements);
  const has = (set: Set<ts.Symbol>, node: ts.Expression) => {
    const symbol = ts.isIdentifier(node) ? symbolOf(node) : undefined;
    return !!symbol && set.has(symbol);
  };
  const rootsAtInputs = (node: ts.Expression): boolean => {
    const at = unwrap(node);
    if (ts.isIdentifier(at)) return has(inputs, at);
    if (ts.isCallExpression(at) && ts.isPropertyAccessExpression(at.expression)) return rootsAtInputs(at.expression.expression);
    return false;
  };
  /** Whether a callback given two values returns one of them as it is: `(a, b) => a ?? b`. */
  const picksOne = (callback: ts.Expression | undefined): boolean => {
    const reducer = callback && types.functionOf(callback);
    if (!reducer) return false;
    const params = new Set(reducer.parameters.flatMap((p) => (ts.isIdentifier(p.name) && symbolOf(p.name) ? [symbolOf(p.name) as ts.Symbol] : [])));
    const results = returnsOf(reducer);
    const isParam = (node: ts.Expression): boolean => {
      const at = unwrap(node);
      if (ts.isBinaryExpression(at) && /^(?:\?\?|\|\|)$/.test(at.operatorToken.getText())) return isParam(at.left) && isParam(at.right);
      if (ts.isConditionalExpression(at)) return isParam(at.whenTrue) && isParam(at.whenFalse);
      return has(params, at);
    };
    return results.length > 0 && results.every(isParam);
  };
  /** Whether an object spreads or assigns the inputs, so a later one's fields overwrite an earlier one's. */
  const mergesOver = (node: ts.Expression): boolean => {
    const at = unwrap(node);
    if (ts.isCallExpression(at) && at.expression.getText() === "Object.assign")
      return at.arguments.some((arg) => ts.isSpreadElement(arg) && rootsAtInputs(arg.expression));
    if (
      ts.isCallExpression(at) &&
      ts.isPropertyAccessExpression(at.expression) &&
      /^reduce(?:Right)?$/.test(at.expression.name.text) &&
      rootsAtInputs(at.expression.expression)
    ) {
      const reducer = at.arguments[0] && types.functionOf(at.arguments[0]);
      return (
        !!reducer &&
        returnsOf(reducer).some((r) => {
          const value = unwrap(r);
          return (
            (ts.isObjectLiteralExpression(value) && value.properties.filter(ts.isSpreadAssignment).length > 1) ||
            (ts.isCallExpression(value) && value.expression.getText() === "Object.assign")
          );
        })
      );
    }
    return false;
  };
  const isOneInput = (node: ts.Expression): boolean => {
    const at = unwrap(node);
    if (ts.isBinaryExpression(at) && /^(?:\?\?|\|\|)$/.test(at.operatorToken.getText())) return isOneInput(at.left);
    if (ts.isConditionalExpression(at)) return isOneInput(at.whenTrue) || isOneInput(at.whenFalse);
    if (ts.isIdentifier(at)) return has(elements, at);
    if (ts.isElementAccessExpression(at)) return rootsAtInputs(at.expression);
    if (!ts.isCallExpression(at) || !ts.isPropertyAccessExpression(at.expression) || !rootsAtInputs(at.expression.expression)) return false;
    const method = at.expression.name.text;
    return /^(?:at|find|findLast|pop|shift)$/.test(method) || (/^reduce(?:Right)?$/.test(method) && picksOne(at.arguments[0]));
  };
  walk(body, (node) => {
    if (ts.isVariableDeclaration(node) && node.initializer) {
      if (ts.isArrayBindingPattern(node.name) && rootsAtInputs(node.initializer)) bindAll(node.name, elements);
      else if (ts.isIdentifier(node.name) && isOneInput(node.initializer)) bindAll(node.name, elements);
    }
    if (ts.isForOfStatement(node) && rootsAtInputs(node.expression) && ts.isVariableDeclarationList(node.initializer))
      for (const d of node.initializer.declarations) bindAll(d.name, elements);
  });
  return returnsOf(fn).find((value) => isOneInput(value) || mergesOver(value)) ?? null;
}

/** What a function returns: its expression body, or each `return`'s value outside the functions within it. */
function returnsOf(fn: ts.SignatureDeclaration): ts.Expression[] {
  const body = "body" in fn ? fn.body : undefined;
  if (!body) return [];
  if (!ts.isBlock(body)) return [body as ts.Expression];
  const out: ts.Expression[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isFunctionLike(node)) return;
    if (ts.isReturnStatement(node) && node.expression) out.push(node.expression);
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(body, visit);
  return out;
}

/** The comments in `text` between `from` and `to`. */
function commentsBetween(text: string, from: number, to: number): string[] {
  const out: string[] = [];
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, text.slice(from, to));
  for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan())
    if (token === ts.SyntaxKind.SingleLineCommentTrivia || token === ts.SyntaxKind.MultiLineCommentTrivia) out.push(scanner.getTokenText());
  return out;
}

/**
 * Each facet `combine` in `file` that gives back one of its inputs, however it picks it (an index,
 * a destructured first, a loop's first, a reduce that keeps one), or merges them so a later input
 * overwrites an earlier one's fields, followed to the function it names in any file. A comment on
 * the facet (or within it, above `combine`) saying the highest, or the last, input "wins" is the
 * reason; without one, two inputs that disagree are dropped silently. `Facet.combineConfig` throws
 * on that conflict, so a combine through it keeps both.
 */
export function keptInputs(program: ts.Program, file: string): Found[] {
  const source = program.getSourceFile(file);
  if (!source) throw new Error(`keptInputs: ${file} isn't in the program`);
  const types = new Types(program.getTypeChecker());
  const found: Found[] = [];
  walk(source, (node) => {
    if (!types.isFacetDefine(node)) return;
    const spec = node.arguments[0];
    if (!spec || !ts.isObjectLiteralExpression(spec)) return;
    for (const prop of spec.properties) {
      if (prop.name?.getText() !== "combine") continue;
      const fn = ts.isMethodDeclaration(prop)
        ? prop
        : ts.isPropertyAssignment(prop)
          ? types.functionOf(prop.initializer)
          : ts.isShorthandPropertyAssignment(prop)
            ? types.functionOf(prop.name)
            : null;
      const kept = fn && keepsOneInput(types, fn);
      if (!kept) continue;
      let statement: ts.Node = node;
      while (!ts.isSourceFile(statement.parent) && !ts.isBlock(statement.parent)) statement = statement.parent;
      const says = commentsBetween(source.text, statement.getFullStart(), prop.getStart()).some((c) => /\bwins\b/.test(c));
      if (!says) found.push({ line: lineOf(prop), code: snippet(prop) });
    }
  });
  return found;
}
