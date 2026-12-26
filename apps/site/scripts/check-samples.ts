// Type-checks every TypeScript sample in the docs (each ```ts and ```tsx block in content/) against the
// packages' and the registry's real exports, as its own module beside its page, so a renamed export, a
// changed signature or a name the sample forgot to import fails here rather than in a reader's app.
// A guide's steps (`<Steps>`) build real files: its blocks with one title are that file, in order,
// and compile as one, so a reader who copies each step in turn has a file that works. A sample
// declares nothing (`declare`): what it uses, it imports or defines. `samples.d.ts` declares the
// few names a page's prose says the reader has: their editor's `view`, `state`, `doc`.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const site = fileURLToPath(new URL("..", import.meta.url));
const content = join(site, "content");

function mdxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? mdxFiles(path) : name.endsWith(".mdx") ? [path] : [];
  });
}

/** Each name a sample imports, as an import of that name alone. */
function importsOf(code: string): [string, string][] {
  const source = ts.createSourceFile("sample.tsx", code, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
  return source.statements.filter(ts.isImportDeclaration).flatMap((decl) => {
    const from = decl.moduleSpecifier.getText(source);
    const clause = decl.importClause;
    if (!clause) return [];
    const type = clause.isTypeOnly ? "type " : "";
    const names: [string, string][] = [];
    if (clause.name) names.push([clause.name.text, `import ${type}${clause.name.text} from ${from};`]);
    const bindings = clause.namedBindings;
    if (bindings && ts.isNamespaceImport(bindings)) names.push([bindings.name.text, `import ${type}* as ${bindings.name.text} from ${from};`]);
    if (bindings && ts.isNamedImports(bindings))
      for (const el of bindings.elements) names.push([el.name.text, `import ${type}{ ${el.getText(source)} } from ${from};`]);
    return names;
  });
}

/** A block of a sample: where its lines start in the sample's code, and on its page. */
type Block = { at: number; line: number };
type Sample = { file: string; mdx: string; code: string; blocks: Block[] };

/** The page line of `line`, a line of `sample`'s code: in the block it falls in. */
function pageLine(sample: Sample, line: number): number {
  const block = sample.blocks.findLast((b) => b.at <= line) ?? sample.blocks[0];
  return block ? block.line + line - block.at : line;
}

const samples: Sample[] = mdxFiles(content).flatMap((mdx) => {
  const found: Sample[] = [];
  const fence = /^```(tsx?)\b([^\n]*)\n([\s\S]*?)^```$/gm;
  const text = readFileSync(mdx, "utf8");
  const steps = [...text.matchAll(/^<Steps>$[\s\S]*?^<\/Steps>$/gm)].map((m) => [m.index, m.index + m[0].length]);
  const guideFiles = new Map<string, Sample>();
  // A fragment (a sample without imports) may use what the page's samples above it imported, as its reader would.
  const imported = new Map<string, string>();
  for (const m of text.matchAll(fence)) {
    const line = text.slice(0, m.index).split("\n").length + 1;
    const sample = m[3] ?? "";
    const title = /\btitle="([^"]+)"/.exec(m[2] ?? "")?.[1];
    const inSteps = steps.some(([from = 0, to = 0]) => m.index >= from && m.index < to);
    const file = title && inSteps ? guideFiles.get(title) : undefined;
    if (file) {
      // The next step's part of the file: the reader adds it under the last.
      file.blocks.push({ at: file.code.split("\n").length - 1, line });
      file.code += `${sample}\n`;
      continue;
    }
    const own = importsOf(sample);
    const preamble = own.length || (title && inSteps) ? "" : [...imported.values()].join("\n");
    for (const [name, decl] of own) if (!imported.has(name)) imported.set(name, decl);
    const code = preamble ? `${preamble}\n${sample}\n` : `${sample}\n`;
    const made = { file: join(dirname(mdx), `__sample_${line}.${m[1]}`), mdx, code, blocks: [{ at: preamble ? preamble.split("\n").length : 0, line }] };
    if (title && inSteps) guideFiles.set(title, made);
    found.push(made);
  }
  // A guide's later file imports the one its steps built (`@/components/chat-composer`) as the reader's app would.
  for (const [title, built] of guideFiles) {
    const path = /^components\/(.+)\.tsx?$/.exec(title)?.[1];
    if (!path) continue;
    const local = `"./${basename(built.file).replace(/\.tsx?$/, "")}"`;
    for (const sample of found) if (sample !== built) sample.code = sample.code.replaceAll(`"@/components/${path}"`, local);
  }
  // A sample is a module: one that exports nothing would share its names with the page's other samples.
  for (const sample of found) sample.code += "export {};\n";
  return found;
});

const config = ts.getParsedCommandLineOfConfigFile(join(site, "tsconfig.json"), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
if (!config) throw new Error("apps/site/tsconfig.json doesn't parse");
const options: ts.CompilerOptions = { ...config.options, noEmit: true, incremental: false, plugins: [], noUnusedLocals: false };

const files = new Map(samples.map((s) => [s.file, s.code]));
const host = ts.createCompilerHost(options);
const { fileExists, readFile, getSourceFile } = host;
host.fileExists = (f) => files.has(f) || fileExists(f);
host.readFile = (f) => files.get(f) ?? readFile(f);
host.getSourceFile = (f, language, ...rest) => {
  const code = files.get(f);
  return code === undefined ? getSourceFile(f, language, ...rest) : ts.createSourceFile(f, code, language, true);
};

const roots = [...files.keys(), join(site, "scripts/samples.d.ts"), join(site, "src/raw.d.ts")];
const program = ts.createProgram(roots, options, host);

let failed = 0;
for (const sample of samples) {
  const source = program.getSourceFile(sample.file);
  if (!source) throw new Error(`${sample.file}: not in the program`);
  const diagnostics = [...program.getSyntacticDiagnostics(source), ...program.getSemanticDiagnostics(source)];
  for (const d of diagnostics) {
    failed++;
    const { line } = d.start === undefined ? { line: 0 } : source.getLineAndCharacterOfPosition(d.start);
    console.error(`${relative(site, sample.mdx)}:${pageLine(sample, line)}  ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`);
  }
  // A `declare` is for the type-checker, not the reader, who would copy it into their app.
  for (const statement of source.statements)
    if (ts.canHaveModifiers(statement) && ts.getModifiers(statement)?.some((m) => m.kind === ts.SyntaxKind.DeclareKeyword)) {
      failed++;
      const { line } = source.getLineAndCharacterOfPosition(statement.getStart(source));
      console.error(`${relative(site, sample.mdx)}:${pageLine(sample, line)}  a sample declares a name: import it, define it, or build it in an earlier step.`);
    }
}
/** What a reader copies besides its types: an `Editor.Content` with no name (an unlabeled `role="textbox"`). */
function unlabeled(source: ts.SourceFile): ts.Node[] {
  const found: ts.Node[] = [];
  const visit = (node: ts.Node) => {
    if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && node.tagName.getText(source) === "Editor.Content") {
      const named = node.attributes.properties.some(
        (a) => ts.isJsxSpreadAttribute(a) || ["aria-label", "aria-labelledby"].includes(a.name?.getText(source) ?? ""),
      );
      if (!named) found.push(node);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

for (const sample of samples) {
  const source = program.getSourceFile(sample.file);
  if (!source) continue;
  for (const node of unlabeled(source)) {
    failed++;
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    console.error(`${relative(site, sample.mdx)}:${pageLine(sample, line)}  <Editor.Content> needs an aria-label or aria-labelledby: the textbox's name.`);
  }
}

// A hook called behind `??`, `||`, `&&` or `?`, in a sample or in the prose's inline code, runs on some renders only.
for (const mdx of mdxFiles(content)) {
  const lines = readFileSync(mdx, "utf8").split("\n");
  lines.forEach((text, i) => {
    if (/(?:\?\?|\|\||&&|\?)\s*use[A-Z]\w*\(/.test(text)) {
      failed++;
      console.error(`${relative(site, mdx)}:${i + 1}  a hook called conditionally: call it on every render, then use its value.`);
    }
  });
}

// The Introduction's setup is Installation's, word for word: each of its code blocks and commands is one there.
{
  const blocks = (text: string) => [...text.matchAll(/^```[^\n]*\n[\s\S]*?^```$|<PackageManagers [^>]*\/>/gm)].map((m) => m[0]);
  const installation = readFileSync(join(content, "docs/installation/index.mdx"), "utf8");
  for (const block of blocks(readFileSync(join(content, "index.mdx"), "utf8")))
    if (!installation.includes(block)) {
      failed++;
      console.error(`content/index.mdx  a setup step Installation doesn't have: ${block.split("\n")[0]}…`);
    }
}

// An extension a sample adds beside the one that already gives it is a line a reader copies for nothing.
{
  const DEFAULTS: Record<string, string> = {
    "composer.sendOnEnter()": "composer()'s own Enter",
    "composer.newLineOnShiftEnter()": "composer()'s own Shift+Enter",
  };
  const shownCode = execFileSync("git", ["ls-files", "content", "../demo/src", "../demo/registry"], { cwd: site, encoding: "utf8" })
    .split("\n")
    .filter((file) => /\.(mdx|tsx?)$/.test(file) && !file.includes("/registry/styles/"));
  for (const file of shownCode) {
    const text = readFileSync(join(site, file), "utf8");
    // On a page, its code blocks; in a source file it shows, all of it.
    const code = file.endsWith(".mdx") ? [...text.matchAll(/^```[^\n]*\n([\s\S]*?)^```$/gm)].map((m) => m[1] ?? "").join("\n") : text;
    for (const [call, given] of Object.entries(DEFAULTS))
      if (code.split("\n").some((line) => line.includes(call) && !line.trimStart().startsWith("//"))) {
        failed++;
        console.error(`${file}  ${call} repeats ${given}: leave it out.`);
      }
  }
}

// A guide's "What's in it" is what its steps build: each name its table gives is in the steps' code.
for (const mdx of mdxFiles(content)) {
  const text = readFileSync(mdx, "utf8");
  const steps = [...text.matchAll(/^<Steps>$[\s\S]*?^<\/Steps>$/gm)].map((m) => m[0]).join("\n");
  const table = /^## What's in it\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(text)?.[1];
  if (!steps || !table) continue;
  const code = new Set([...steps.matchAll(/^```tsx?\b[^\n]*\n([\s\S]*?)^```$/gm)].flatMap((m) => m[1]?.match(/[A-Za-z_$][\w$]*/g) ?? []));
  // The rows under the header and its rule.
  const rows = table.split("\n").filter((line) => /^\|(?! *-)/.test(line));
  for (const row of rows.slice(1)) {
    const given = row.split("|")[2] ?? "";
    const missing = [...given.matchAll(/`([^`]+)`/g)].flatMap((m) => m[1]?.match(/[A-Za-z_$][\w$]*/g) ?? []).filter((name) => !code.has(name));
    if (missing.length) {
      failed++;
      console.error(`${relative(site, mdx)}  "What's in it" gives ${missing.join(", ")}, which no step uses: add it to a step, or leave it to the demo.`);
    }
  }
}

if (failed) {
  console.error(`\n${failed} error${failed === 1 ? "" : "s"} in the docs' code samples`);
  process.exit(1);
}
console.log(`${samples.length} code samples type-check`);
