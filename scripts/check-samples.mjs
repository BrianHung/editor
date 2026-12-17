// Fails when a code sample in a README or the docs doesn't compile. Every ```ts and ```tsx block in
// the packages' READMEs, the root README, docs/ and the site's pages is type-checked against the
// sources, as a module of its own: a sample imports what it uses. A block that is a piece of a larger
// program (a JSX tree, an object's fields, a line to change) says so in its info string,
// ```ts fragment, and is skipped. A sample may use, without declaring them, the names a page's prose
// says it has (`PRELUDE`, below): an editor's `view`, `state`, `schema`, `doc`, `tr`, `dispatch` and
// `extension`, and the app's own functions and data that the library calls (`save`, `post`,
// `people`, `myStorage`), which are typed loosely: a sample is checked for its use of the library.
//
//   node scripts/check-samples.mjs          check, and print how many samples compiled
//   node scripts/check-samples.mjs --list   also list each sample's file and line
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repo = fileURLToPath(new URL("..", import.meta.url));
const out = join(repo, "node_modules/.cache/samples");

const pages = ["README.md", "packages/*/README.md", "docs/*.md", "docs/**/*.md", "apps/site/content/*.mdx", "apps/site/content/**/*.mdx"];
const files = execFileSync("git", ["ls-files", ...pages], { cwd: repo, encoding: "utf8" })
  .split("\n")
  .filter(Boolean);

/** Each ```ts or ```tsx block: its file, the line its code starts on, its language and code. */
function* samplesOf(file) {
  const lines = readFileSync(join(repo, file), "utf8").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const open = /^(\s*)(`{3,})(ts|tsx)(?:\s+(.*))?$/.exec(lines[i] ?? "");
    if (!open) continue;
    const [, indent = "", fence = "", lang = "ts", info = ""] = open;
    const start = i + 1;
    let end = start;
    while (end < lines.length && !(lines[end] ?? "").startsWith(`${indent}${fence}`)) end++;
    const code = lines.slice(start, end).map((line) => line.slice(indent.length));
    i = end;
    if (/\bfragment\b/.test(info)) continue;
    yield { file, line: start + 1, lang, code: code.join("\n") };
  }
}

/** The names every sample may use: the editor it is about. */
const PRELUDE = `import type { Extension } from "@editor-components/core";
import type { Node, Schema } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
declare global {
  const view: EditorView;
  const state: EditorState;
  const schema: Schema;
  const doc: Node;
  const tr: Transaction;
  const dispatch: (tr: Transaction) => void;
  const extension: Extension;
  // The app's own.
  const save: any;
  const post: any;
  const people: any;
  const myStorage: any;
  const toast: any;
  const content: any;
  const reply: any;
  const getPage: any;
  const searchPages: any;
  const searchIssues: any;
  const openThread: any;
  const addThread: any;
  const editLast: any;
  const replying: boolean;
  const highlights: any;
  const fragment: any;
  const awareness: any;
  const provider: any;
  const handle: any;
  const path: any;
  const adapter: any;
  const pages: any[];
  const findPage: any;
  const writeWiki: any;
  const attach: any;
  const insertChart: any;
  const render: any;
  const onCancel: any;
  const message: any;
  const stopReplying: () => void;
  const giveIds: any;
  const BLOCKS: any[];
  const PEOPLE: { id: string; name: string }[];
  const Thread: any;
  const id: string;
  const newId: () => string;
  const pos: number;
  const from: number;
  const to: number;
}
`;

const samples = files.flatMap((file) => [...samplesOf(file)]);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "prelude.d.ts"), PRELUDE);
const byPath = new Map();
samples.forEach((sample, n) => {
  const path = join(out, `sample${n}.${sample.lang}`);
  // `export {}` makes each a module, so two samples' names never meet.
  writeFileSync(path, `${sample.code}\nexport {};\n`);
  byPath.set(path, sample);
});

const demo = join(repo, "apps/demo");
const options = {
  ...ts.convertCompilerOptionsFromJson(JSON.parse(readFileSync(join(repo, "tsconfig.base.json"), "utf8")).compilerOptions, repo).options,
  noEmit: true,
  types: ["node", "react", "react-dom", "vite/client"],
  typeRoots: [join(repo, "node_modules/@types")],
  baseUrl: demo,
  // The registry's parts and blocks as an app that installed them imports them, as the demo does.
  paths: {
    ...Object.fromEntries(readdirSync(join(demo, "registry/blocks")).map((block) => [`@/components/${block}`, [`./registry/blocks/${block}/${block}`]])),
    "@/registry/*": ["./registry/*"],
    "@/components/ui/*": ["./registry/*", "./src/components/ui/*"],
    "@/components/*": ["./registry/*", "./src/components/*"],
    "@/lib/*": ["./registry/*", "./src/lib/*"],
    "@/*": ["./src/*"],
  },
};
const program = ts.createProgram([join(out, "prelude.d.ts"), ...byPath.keys()], options);
const failing = new Set();
const problems = ts
  .getPreEmitDiagnostics(program)
  .filter((d) => d.file && byPath.has(d.file.fileName))
  .map((d) => {
    const sample = byPath.get(d.file.fileName);
    failing.add(sample);
    const { line } = d.file.getLineAndCharacterOfPosition(d.start ?? 0);
    return `${sample.file}:${sample.line + line}: ${ts.flattenDiagnosticMessageText(d.messageText, "\n  ")}`;
  });

if (process.argv.includes("--list")) for (const s of samples) console.log(`${s.file}:${s.line}`);
if (problems.length) {
  console.error(problems.join("\n"));
  console.error(`check-samples: ${problems.length} errors in ${failing.size} of ${samples.length} code samples.`);
  process.exit(1);
}
rmSync(out, { recursive: true, force: true });
console.log(`check-samples: ${samples.length} code samples in ${new Set(samples.map((s) => s.file)).size} files compile.`);
