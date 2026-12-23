// Fails on an exported command of the wrong shape (docs/api-conventions.md, "Commands"). As in
// prosemirror-commands and CodeMirror, a command that needs nothing is a `Command` value
// (`joinBackward`, `undo`, `bold.toggle`), and one that needs arguments is a creator, a function
// returning a `Command` (`setBlockType(type, attrs?)`). The house rule goes further than
// prosemirror-commands, whose `splitBlockAs()` can be called with nothing: a function exported from a
// package entry that returns a `Command` must take at least one argument its caller has to give, and
// one with none, or with only optional ones, is refused. Export the command for the default instead, and a creator
// named for what it takes (`toggleCodeWrap` and `toggleCodeWrapAt(pos)`). A rest parameter counts as
// given, as `chainCommands(...commands)`'s does. Nor may a creator take a positional optional after
// another: they go in one options object (`setMediaAttrs(attrs, { pos, name })`).
// With --list, prints every exported command and its shape instead; with --json, the same as JSON
// (`{ kind, name, entry, where }`), which the repo's dry-run test runs.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const SOURCE = "@editor-components/source";
const repo = fileURLToPath(new URL("..", import.meta.url));
const packagesDir = join(repo, "packages");

const entries = [];
for (const name of readdirSync(packagesDir)) {
  if (name === "test-utils") continue;
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(join(packagesDir, name, "package.json"), "utf8"));
  } catch {
    continue;
  }
  for (const [subpath, target] of Object.entries(manifest.exports ?? {})) {
    const source = target && typeof target === "object" ? target[SOURCE] : null;
    if (typeof source === "string" && /\.tsx?$/.test(source))
      entries.push({ id: `${manifest.name}${subpath.slice(1)}`, file: join(packagesDir, name, source) });
  }
}

const program = ts.createProgram(
  entries.map((e) => e.file),
  {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    customConditions: [SOURCE],
    jsx: ts.JsxEmit.ReactJSX,
    strict: true,
    skipLibCheck: true,
    noEmit: true,
  },
);
const checker = program.getTypeChecker();

/** The type's symbol name, through an alias. */
const nameOf = (type) => (type.aliasSymbol ?? type.getSymbol())?.getName();

/**
 * Whether `type` is prosemirror-state's `Command`: a function of an `EditorState` and an optional
 * dispatch of a `Transaction`, returning a boolean. A predicate of a state (`isEditable(state)`) isn't.
 */
function isCommand(type) {
  const signatures = type.getCallSignatures();
  if (signatures.length !== 1) return false;
  const [signature] = signatures;
  const [state, dispatch] = signature.getParameters();
  if (!state || !dispatch || checker.typeToString(signature.getReturnType()) !== "boolean") return false;
  if (nameOf(checker.getTypeOfSymbol(state)) !== "EditorState") return false;
  const dispatchType = checker.getNonNullableType(checker.getTypeOfSymbol(dispatch));
  const [tr] = dispatchType.getCallSignatures()[0]?.getParameters() ?? [];
  return !!tr && nameOf(checker.getTypeOfSymbol(tr)) === "Transaction";
}

/** Whether a caller may leave the parameter out: it is optional, or has a default. A rest parameter is not. */
const isOptional = (parameter) => {
  const declaration = parameter.valueDeclaration;
  return !!declaration && ts.isParameter(declaration) && !declaration.dotDotDotToken && checker.isOptionalParameter(declaration);
};

/**
 * What is wrong with where a creator takes a block's position (docs/api-conventions.md, "Commands"),
 * or null: a required `pos` is the first argument of an `…At` creator, and an optional one the last
 * argument of a setter, which acts on the selection's block without it.
 */
function positionProblem(name, parameters) {
  const at = parameters.findIndex((p) => p.getName() === "pos");
  if (at < 0) return null;
  if (isOptional(parameters[at])) return at === parameters.length - 1 ? null : "whose optional pos isn't last.";
  if (at !== 0) return "whose required pos isn't first.";
  return name.endsWith("At") || EXCEPT.has(name) ? null : "whose required pos is first, but whose name doesn't end in At.";
}

/** Core's forms of prosemirror-commands' creators, which keep its signatures: `toggleMark(type, attrs?, options?)`. */
const PROSEMIRROR_SIGNATURES = new Set(["toggleMark"]);

/** Creators that take a required `pos` and have no form for the selection's block, so no `…At` to tell them apart from. */
const EXCEPT = new Set(["insertParagraph", "blockActions.insertAt"]);

const bad = [];
const list = [];
const seen = new Set();
for (const entry of entries) {
  const source = program.getSourceFile(entry.file);
  const module = source && checker.getSymbolAtLocation(source);
  if (!module) continue;
  for (const symbol of checker.getExportsOfModule(module)) {
    const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    if (!(target.flags & (ts.SymbolFlags.Function | ts.SymbolFlags.Variable))) continue;
    const declaration = target.valueDeclaration ?? target.declarations?.[0];
    if (!declaration) continue;
    const type = checker.getTypeOfSymbolAtLocation(target, declaration);
    if (!check(symbol.getName(), type, declaration, entry) && target.flags & ts.SymbolFlags.Function) {
      // A feature's commands are members of it (naming.md R4): `heading.set`, `codeBlock.exit`.
      for (const member of type.getProperties()) {
        const memberDeclaration = member.valueDeclaration ?? member.declarations?.[0];
        if (memberDeclaration)
          check(`${symbol.getName()}.${member.getName()}`, checker.getTypeOfSymbolAtLocation(member, memberDeclaration), memberDeclaration, entry);
      }
    }
  }
}

/** Lists `name` if it is a command or a creator of one, and checks a creator's shape. Whether it was one. */
function check(name, type, declaration, entry) {
  const where = `${declaration.getSourceFile().fileName.slice(repo.length)}:${declaration.getSourceFile().getLineAndCharacterOfPosition(declaration.getStart()).line + 1}`;
  if (isCommand(type)) {
    if (!seen.has(where)) list.push({ kind: "value", name, entry: entry.id, where });
    seen.add(where);
    return true;
  }
  let creator = false;
  for (const signature of type.getCallSignatures()) {
    const returned = signature.getReturnType();
    if (!isCommand(returned)) continue;
    creator = true;
    if (seen.has(where)) continue;
    const parameters = signature.getParameters();
    list.push({ kind: "creator", name, entry: entry.id, where });
    if (!parameters.some((p) => !isOptional(p)))
      bad.push(
        `${where}: ${entry.id} exports ${name}, a command creator that needs no arguments.\n  A command that needs nothing is the Command itself, as prosemirror-commands' joinBackward is (a house rule: no creator callable with nothing): export it as a value, and a creator with required arguments for any other form (codeBlock.toggleWrap, codeBlock.toggleWrapAt(pos)).`,
      );
    if (!PROSEMIRROR_SIGNATURES.has(name) && parameters.some((p, i) => i > 0 && isOptional(p) && isOptional(parameters[i - 1])))
      bad.push(`${where}: ${entry.id} exports ${name}, a command creator with a positional optional after another: put them in one options object.`);
    const position = positionProblem(name, parameters);
    if (position) bad.push(`${where}: ${entry.id} exports ${name}, ${position}`);
  }
  if (creator) seen.add(where);
  return creator;
}

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(list));
} else if (process.argv.includes("--list")) {
  console.log(
    list
      .map(({ kind, name, where }) => `${kind.padEnd(8)} ${name}${kind === "creator" ? "(…)" : ""}  ${where}`)
      .sort()
      .join("\n"),
  );
} else {
  for (const line of bad) console.error(line);
  if (bad.length) process.exit(1);
}
