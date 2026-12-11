// Fails on an exported command of the wrong shape (docs/api-conventions.md, "Commands"). As in
// prosemirror-commands and CodeMirror: a command that takes no arguments is a `Command` value
// (`joinBackward`, `undo`, `toggleBold`), and only one that takes arguments is a creator, a function
// returning a `Command` (`setBlockType(type, attrs)`). So a function exported from a package entry
// that takes no parameters and returns a `Command` is refused: export the command itself.
// With --list, prints every exported command and its shape instead.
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
    const where = `${declaration.getSourceFile().fileName.slice(repo.length)}:${declaration.getSourceFile().getLineAndCharacterOfPosition(declaration.getStart()).line + 1}`;
    if (seen.has(where)) continue;
    seen.add(where);
    if (isCommand(type)) {
      list.push(`value    ${symbol.getName()}  ${where}`);
      continue;
    }
    for (const signature of type.getCallSignatures()) {
      const returned = signature.getReturnType();
      if (!isCommand(returned)) continue;
      const takes = signature.getParameters().length;
      list.push(`creator  ${symbol.getName()}(${takes ? "…" : ""})  ${where}`);
      if (takes === 0) bad.push(`${where}: ${entry.id} exports ${symbol.getName()}, a command creator that takes no arguments.`);
    }
  }
}

if (process.argv.includes("--list")) {
  console.log(list.sort().join("\n"));
} else {
  for (const line of bad)
    console.error(`${line}\n  A command with no arguments is the Command itself, as prosemirror-commands' joinBackward is: export it as a value.`);
  if (bad.length) process.exit(1);
}
