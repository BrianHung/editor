// Fails when the docs (apps/site/content) tell a reader something their app won't bear out:
// - a demo the docs show as code (an `@/pages/…?raw` import) wouldn't compile in a reader's app: each is
//   type-checked with its `@/` imports resolved only as `shadcn add` installs them (installs.mjs) and
//   shadcn's own parts, and its packages by their published names. A site-only file (`@/styles/kit`) or
//   a registry file imported from the wrong folder fails here;
// - the prose names an export from a package ("`textDirection` from `@editor-components/core`") that
//   the package doesn't export, checked the same way;
// - a registry item a reader installs has no page (`docs/<name>/`) and no section of its own (a heading
//   with the id `[#<name>]` on a page that says `shadcn add @editor/<name>`); plumbing that only other
//   items install, like shadcn's `lib/utils`, is listed in PLUMBING;
// - a page's frontmatter reads differently from what its line says: an unquoted value with ` #` in it
//   is cut there, as YAML takes the rest for a comment;
// - a link to a docs page, written in a page or the site's source or made for a registry item
//   (`registryDoc`), goes to a page or a section that doesn't exist.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { installs, registryItems } from "./installs.mjs";
import { PLUMBING } from "../../site/src/docs/items.ts";
import { registryDoc } from "../../site/src/docs/registry.ts";

const demo = fileURLToPath(new URL("..", import.meta.url));
const root = join(demo, "../..");
const content = join(root, "apps/site/content");

const mdx = (dir) =>
  readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? mdx(join(dir, name)) : name.endsWith(".mdx") ? [join(dir, name)] : []));
const pages = mdx(content).map((file) => ({ file, text: readFileSync(file, "utf8") }));
const problems = [];

// Frontmatter: an unquoted value YAML would cut (` #` starts a comment) or misread (`: ` starts a
// mapping, a leading indicator starts something else) must be quoted.
for (const { file, text } of pages) {
  const front = /^---\n([\s\S]*?)\n---/.exec(text)?.[1];
  for (const line of front?.split("\n") ?? []) {
    const [, key, raw = ""] = /^(\w+):\s*(.*)$/.exec(line) ?? [];
    if (!key || /^(["'|>]|$)/.test(raw)) continue;
    if (/ #|: |^[-?:,[\]{}#&*!%@`]/.test(raw))
      problems.push(`${relative(root, file)}: frontmatter \`${key}\` isn't quoted, and YAML reads it as less than its line says; quote it`);
  }
}

// Registry items, each with a page or a section of its own. Plumbing is installed by the items that
// need it and has no page, as shadcn's `lib/utils` has none.
const pageIds = new Set(pages.map(({ file }) => relative(join(content, "docs"), file).split("/")[0]));
for (const item of registryItems) {
  if (item.type === "registry:lib" || PLUMBING.has(item.name) || pageIds.has(item.name)) continue;
  const adds = new RegExp(`shadcn@latest add [^"\\n]*@editor/${item.name}(?![\\w-])`);
  const section = pages.some(({ text }) => text.includes(`[#${item.name}]`) && adds.test(text));
  if (!section)
    problems.push(`registry item ${item.name} has no page (docs/${item.name}/) and no section: a heading ending [#${item.name}] on a page that installs it`);
}

// Links to docs pages: each goes to a page, or a redirect the site serves, and its #section to a
// heading there, by its `[#id]` or its slug.
const slug = (heading) =>
  heading
    .toLowerCase()
    .replace(/[`*_]/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s/g, "-");
const anchors = new Map(
  pages.map(({ file, text }) => {
    const prose = text.replace(/^```[\s\S]*?^```/gm, "");
    const ids = [...prose.matchAll(/^#{1,6} (.*)$/gm)].map(([, heading]) => /\[#([\w-]+)\]\s*$/.exec(heading)?.[1] ?? slug(heading));
    return [relative(join(content, "docs"), file).split("/")[0], new Set(ids)];
  }),
);
const redirects = new Set([...readFileSync(join(root, "apps/site/scripts/assets.ts"), "utf8").matchAll(/\["(\/docs\/[^"]*)", "/g)].map(([, from]) => from));
const linkProblem = (href) => {
  const [path, section] = href.split("#");
  if (redirects.has(path)) return;
  const page = /^\/docs\/([\w-]+)\/$/.exec(path)?.[1];
  if (!page || !anchors.has(page)) return `${href} is no page`;
  if (section && !anchors.get(page).has(section)) return `${href}: the page has no section #${section}`;
};
const siteSource = (dir) =>
  readdirSync(dir).flatMap((name) =>
    statSync(join(dir, name)).isDirectory() ? siteSource(join(dir, name)) : /\.(tsx?|mdx)$/.test(name) ? [join(dir, name)] : [],
  );
for (const file of [...pages.map(({ file }) => file), ...siteSource(join(root, "apps/site/src"))]) {
  const text = readFileSync(file, "utf8");
  for (const [, href] of text.matchAll(/(?:\]\(|href=["{`]+)(\/docs\/[^)"'`\s}]*)/g)) {
    if (href.includes("${")) continue;
    const problem = linkProblem(href);
    if (problem) problems.push(`${relative(root, file)}: links to ${problem}`);
  }
}
for (const item of registryItems) {
  const doc = registryDoc(item.name);
  const problem = doc && linkProblem(doc);
  if (problem) problems.push(`registry item ${item.name} links to ${problem}: set its page in apps/site/src/docs/items.ts`);
}

// Exports the prose names: "`name` from `@editor-components/x`", "`name.member(…)` from …".
const named = new Map();
for (const { file, text } of pages) {
  const prose = text.replace(/^```[\s\S]*?^```/gm, "");
  for (const m of prose.matchAll(/`([A-Za-z_$][\w$]*)((?:\.[A-Za-z_$][\w$]*)*)(?:\([^`]*\))?` from `(@editor-components\/[a-z0-9/-]+)`/g))
    named.set(`${m[3]} ${m[1]}${m[2]}`, relative(root, file));
}
const proseFile = join(demo, "src/__prose-exports.ts");
const proseLines = [];
const proseAt = [];
for (const [key, file] of named) {
  const [from, path] = key.split(" ");
  const [name, ...members] = path.split(".");
  const local = `_${proseLines.length}`;
  proseLines.push(
    members.length
      ? `import { ${name} as ${local} } from "${from}"; export type T${local} = typeof ${local}.${members.join(".")};`
      : `export type { ${name} as ${local} } from "${from}";`,
  );
  proseAt.push(`${file}: \`${path}\` from \`${from}\``);
}
const proseSource = `${proseLines.join("\n")}\n`;

const shown = [
  ...new Set(
    mdx(content).flatMap((file) => [...readFileSync(file, "utf8").matchAll(/from "@\/pages\/([^"?]+)\?raw"/g)].map((m) => join(demo, "src/pages", m[1] ?? ""))),
  ),
];

// An app's `@/` paths: the registry's files where they install, shadcn's parts and its `cn`.
const paths = Object.fromEntries([...installs].map(([at, { source }]) => [at, [source]]));
for (const file of readdirSync(join(demo, "src/components/ui")))
  paths[`@/components/ui/${file.replace(/\.tsx?$/, "")}`] ??= [join(demo, "src/components/ui", file)];
paths["@/lib/utils"] = [join(demo, "src/lib/utils.ts")];

const config = ts.getParsedCommandLineOfConfigFile(join(demo, "tsconfig.json"), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
if (!config) throw new Error("apps/demo/tsconfig.json doesn't parse");
const options = { ...config.options, paths, baseUrl: undefined, noEmit: true, incremental: false };
// The prose's exports are one file that exists only here.
const host = ts.createCompilerHost(options);
const { getSourceFile, fileExists, readFile } = host;
host.fileExists = (name) => name === proseFile || fileExists(name);
host.readFile = (name) => (name === proseFile ? proseSource : readFile(name));
host.getSourceFile = (name, version, ...rest) => (name === proseFile ? ts.createSourceFile(name, proseSource, version) : getSourceFile(name, version, ...rest));
const program = ts.createProgram([...shown, proseFile], options, host);
for (const d of ts.getPreEmitDiagnostics(program)) {
  if (!d.file || d.file.fileName.includes("/node_modules/")) continue;
  const { line } = d.file.getLineAndCharacterOfPosition(d.start ?? 0);
  const message = ts.flattenDiagnosticMessageText(d.messageText, "\n");
  if (d.file.fileName === proseFile) problems.push(`${proseAt[line]}, which it doesn't export: ${message}`);
  else
    problems.push(
      `${relative(root, d.file.fileName)}:${line + 1}  ${message} (the docs show this demo as code to copy; it must compile in an app with the registry installed)`,
    );
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(
  `usage: the ${shown.length} demos the docs show compile as an installed app would, the ${named.size} exports the prose names exist, every installable item has a page or a section, every docs link goes to a page and section that exist, and each page's frontmatter reads as written`,
);
