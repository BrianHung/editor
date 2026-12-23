// Fails when the docs (apps/site/content) tell a reader something their app won't bear out:
// - a demo the docs show as code (an `@/pages/…?raw` import) wouldn't compile in a reader's app: each is
//   type-checked with its `@/` imports resolved only as `shadcn add` installs them (installs.mjs) and
//   shadcn's own parts, and its packages by their published names. A site-only file (`@/styles/kit`) or
//   a registry file imported from the wrong folder fails here;
// - the prose names an export from a package ("`textDirection` from `@editor-components/core`") that
//   the package doesn't export, checked the same way;
// - a page or the API tables (apps/site/src/docs/api.ts) name, in backticks, a `PascalCase` or
//   `camelCase` name no package, registry item or shown demo exports or declares, nor a library they
//   build on: a removed name (`ModeLabels`) or a misspelt one;
// - a registry item a reader installs has no page (`docs/<name>/`) and no section of its own (a heading
//   with the id `[#<name>]` on a page that says `shadcn add @editor/<name>`); plumbing that only other
//   items install, like shadcn's `lib/utils`, is listed in PLUMBING;
// - a page's frontmatter reads differently from what its line says: an unquoted value with ` #` in it
//   is cut there, as YAML takes the rest for a comment;
// - a link to a docs page, written in a page or the site's source or made for a registry item
//   (`registryDoc`), goes to a page or a section that doesn't exist;
// - a demo page (an `index.html` the demo builds) has no `<title>`, so its tab and its search result read
//   as its address;
// - the home page's description doesn't open with the site's tagline (`TAGLINE`);
// - the prose counts the toggle headings ("Toggle heading 1, 2 and 3") other than the slash menu
//   has them (`slashOrder`).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { installs, registryItems } from "./installs.mjs";
import { PLUMBING } from "../../site/src/docs/items.ts";
import { registryDoc } from "../../site/src/docs/registry.ts";
import { TAGLINE } from "../../site/src/lib/tagline.ts";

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

// Names in backticks: `Name`, `name()`, `Name.member`. Each must be exported by a package, a registry
// item or a demo the docs show; a member, prop or option (`onSend`, `blockHandle.dragBlock`) must at
// least be declared in their code; anything else must be a library's they build on (its types) or the
// platform's (TypeScript's lib).
const sourceFiles = (dir) =>
  readdirSync(dir).flatMap((name) => {
    if (name === "node_modules" || name === "test" || name === "dist") return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : /\.(tsx?|mts|d\.ts)$/.test(name) ? [path] : [];
  });
const words = (text, into) => {
  for (const [word] of text.matchAll(/[A-Za-z_$][\w$]*/g)) into.add(word);
};
const ours = [
  ...readdirSync(join(root, "packages")).flatMap((pkg) => {
    const src = join(root, "packages", pkg, "src");
    return statSync(join(root, "packages", pkg)).isDirectory() && readdirSync(join(root, "packages", pkg)).includes("src") ? sourceFiles(src) : [];
  }),
  ...sourceFiles(join(demo, "registry")),
].map((file) => readFileSync(file, "utf8"));
const exported = new Set();
const declared = new Set();
// A demo the docs show is the reader's code: what it declares is theirs to name.
for (const file of shown) {
  const text = readFileSync(file, "utf8");
  words(text, declared);
  for (const [, name] of text.matchAll(/(?:function|const|let|class|interface|type)\s+([\w$]+)/g)) exported.add(name);
}
for (const text of ours) {
  words(text, declared);
  for (const m of text.matchAll(
    /export\s+(?:declare\s+)?(?:default\s+)?(?:async\s+)?(?:abstract\s+)?(?:const|let|var|function\*?|class|interface|type|enum|namespace)\s+([\w$]+)|export\s+\*\s+as\s+([\w$]+)/g,
  ))
    exported.add(m[1] ?? m[2]);
  for (const [, list] of text.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g))
    for (const part of list.split(",")) {
      const name = part
        .trim()
        .replace(/^type\s+/, "")
        .split(/\s+as\s+/)
        .pop();
      if (name) exported.add(name);
    }
}
// The libraries the packages and the demos build on, and the platform: every name in their types.
const libraries = new Set();
const typesOf = (dir, depth = 0) =>
  depth > 4 || !statSync(dir, { throwIfNoEntry: false })?.isDirectory()
    ? []
    : readdirSync(dir).flatMap((name) => {
        if (name === "node_modules") return [];
        const path = join(dir, name);
        return statSync(path).isDirectory() ? typesOf(path, depth + 1) : /\.d\.(c|m)?ts$/.test(name) ? [path] : [];
      });
const manifests = [...readdirSync(join(root, "packages")).map((pkg) => join(root, "packages", pkg, "package.json")), join(demo, "package.json")];
const dependencies = new Set(
  manifests.flatMap((file) => {
    const manifest = statSync(file, { throwIfNoEntry: false }) ? JSON.parse(readFileSync(file, "utf8")) : {};
    return Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies }).filter((name) => !name.startsWith("@editor-components/"));
  }),
);
for (const name of dependencies)
  for (const dir of [join(root, "node_modules", name), join(root, "node_modules/@types", name.replace(/^@(.*)\//, "$1__"))])
    for (const file of typesOf(dir)) words(readFileSync(file, "utf8"), libraries);
const lib = join(root, "node_modules/typescript/lib");
for (const file of readdirSync(lib)) if (/^lib\..*\.d\.ts$/.test(file)) words(readFileSync(join(lib, file), "utf8"), libraries);
// Names the docs compare against, from libraries none of the packages installs.
const ELSEWHERE = new Set(["StateEffect", "StateField", "EditorSelection", "ViewPlugin"]);
const apiTables = join(root, "apps/site/src/docs/api.ts");
// A table's first cell is often a name without backticks (`["usePageHeader()", …]`); read it as one.
const firstCells = (text) =>
  [...text.matchAll(/^\s*\["([^"`]+)",/gm)]
    .flatMap(([, cell]) => cell.split(", "))
    .filter((part) => /^[A-Za-z_$][\w$.]*(<[^>]*>)?(\(.*\))?$/.test(part))
    .map((part) => `\`${part}\``)
    .join("\n");
for (const { file, text } of [...pages, { file: apiTables, text: `${readFileSync(apiTables, "utf8")}\n${firstCells(readFileSync(apiTables, "utf8"))}` }]) {
  const prose = text.replace(/^```[\s\S]*?^```/gm, "");
  const unknown = new Set();
  for (const [, name, members] of prose.matchAll(/`([A-Za-z_$][\w$]*)((?:\.[A-Za-z_$][\w$]*)*)(?:<[^`]*>)?(?:\([^`]*\))?`/g)) {
    const pascal = /^[A-Z][a-z0-9]+[A-Z]/.test(name) || (/^[A-Z][a-z]/.test(name) && members !== "");
    const camel = /^[a-z][a-z0-9]*[A-Z]/.test(name);
    if (!pascal && !camel) continue;
    const known = pascal || name.startsWith("use") ? exported.has(name) : declared.has(name);
    if (!known && !libraries.has(name) && !ELSEWHERE.has(name)) unknown.add(name);
  }
  for (const name of unknown)
    problems.push(`${relative(root, file)}: names \`${name}\`, which no package, registry item or shown demo exports, nor a library they build on`);
}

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
for (const page of [
  "index.html",
  ...readdirSync(demo)
    .filter((dir) => statSync(join(demo, dir)).isDirectory() && dir !== "node_modules")
    .map((dir) => join(dir, "index.html")),
]) {
  let html;
  try {
    html = readFileSync(join(demo, page), "utf8");
  } catch {
    continue;
  }
  if (!/<title>[^<\s][^<]*<\/title>/.test(html)) problems.push(`apps/demo/${page} has no <title>`);
}
const home = readFileSync(join(content, "index.mdx"), "utf8").match(/^description: (.*)$/m)?.[1] ?? "";
if (!home.startsWith(TAGLINE)) problems.push(`apps/site/content/index.mdx: its description should open with the tagline, "${TAGLINE}"`);
// The toggle headings, as the docs count them ("Toggle heading 1, 2 and 3", "`toggle-heading-1` to
// `toggle-heading-4`"): as many as the slash menu has (`slashOrder`).
const slashOrder = [...readFileSync(join(demo, "registry/slash-menu.tsx"), "utf8").matchAll(/^ {2}"([\w-]+)",$/gm)].map((m) => m[1]);
const toggleHeadings = slashOrder.filter((id) => /^toggle-heading-\d$/.test(id)).length;
for (const { file, text } of pages)
  for (const [phrase, last] of text.matchAll(/\b[Tt]oggle[ -]heading[ -]1`?(?:, \d)*,? (?:and|to) `?(?:toggle-heading-)?(\d)\b/g))
    if (Number(last) !== toggleHeadings) problems.push(`${relative(root, file)}: "${phrase}", but the slash menu has ${toggleHeadings} toggle headings`);
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(
  `usage: the ${shown.length} demos the docs show compile as an installed app would, the ${named.size} exports the prose names exist, every API name in backticks exists, every installable item has a page or a section, every docs link goes to a page and section that exist, each page's frontmatter reads as written, every demo page has a title, and the docs count the toggle headings as the slash menu has them`,
);
