// Writes each registry style's copies of the parts it restyles:
//
//   npm run build:styles [-- --check]
//
// A style is `registry/styles/<style>.ts`: each part's hook (its `data-slot`, or a `cn-*` class) and
// the classes the style gives it. Its copies are the parts with those classes merged in
// (registry-style.mjs), and every module between them and what shows the style, its block and the
// gallery's surfaces, importing the copies: `registry/styles/<style>/<file>` for the registry's
// files and the block's, `src/styles/<style>/<file>` for the site's. A module the style doesn't
// reach stays the one module, so a context in it is shared. A copy a style writes itself, with no
// header, is its own: kept as it is, and imported by the copies around it, as the text's classes
// (`registry/styles/<style>/editor-text.ts`) are. `--check` fails when a copy is out of date
// (`npm run check`).
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { applyStyle, hooksOf } from "./registry-style.mjs";

const demo = fileURLToPath(new URL("..", import.meta.url));
const registry = join(demo, "registry");
const src = join(demo, "src");
const STYLES = { notion: "notion-page", linear: "linear-issue", slack: "slack-composer", claude: "claude-composer", chatgpt: "chatgpt-composer" };
// What shows a style besides its block: the gallery's surfaces, each style's copy imported by the gallery,
// and a scene's (`src/styles/<style>/scene.tsx`) parts, which it imports from the style's copies.
const SHOWN_IN = ["pages/gallery/surfaces.tsx"];
const check = process.argv.includes("--check");
const WRITTEN = "written by `npm run build:styles`";

/** A style's map, from its module: `export default { … } satisfies …`. */
export function readStyle(style) {
  const file = join(registry, "styles", `${style}.ts`);
  if (!existsSync(file)) return {};
  const text = readFileSync(file, "utf8");
  const body = text.slice(text.indexOf("export default") + "export default".length).replace(/\s+satisfies[^;]*;?\s*$/, "");
  return new Function(`return (${body});`)();
}

const file = (base) =>
  [`${base}.tsx`, `${base}.ts`, join(base, "index.tsx"), join(base, "index.ts")].find(existsSync) ??
  (existsSync(base) && /\.tsx?$/.test(base) ? base : undefined);
/** The file an import names, as the demo resolves it (vite.config.ts, tsconfig.json), or undefined for a package. */
function resolve(spec, from) {
  if (spec.startsWith(".")) return file(join(dirname(from), spec));
  const alias = /^@\/(components\/ui|components|lib)\/(.+)$/.exec(spec);
  if (alias) return file(join(registry, alias[2])) ?? file(join(src, alias[1], alias[2]));
  if (spec.startsWith("@/registry/")) return file(join(registry, spec.slice("@/registry/".length)));
  if (spec.startsWith("@/")) return file(join(src, spec.slice(2)));
  return undefined;
}
const IMPORT = /^((?:import|export)\s[^;]*?from\s+")([^"]+)(")/gms;
const SIDE_IMPORT = /^(import\s+")([^"]+)(")/gm;
const importsOf = (code) => [...code.matchAll(IMPORT), ...code.matchAll(SIDE_IMPORT)].map((m) => m[2]);

/** A registry part: a file of the registry's own, not a block's or a style's. The site's modules besides
 * what shows a style (the kit, the showcase) are shared by every style, so the closure stays in the registry. */
const isPart = (path) =>
  path.startsWith(registry) && !path.startsWith(join(registry, "blocks")) && !path.startsWith(join(registry, "styles")) && /\.tsx?$/.test(path);
/** A style's own copy of a registry part, which it writes itself, if it has one. */
function ownCopy(style, path) {
  const at = join(registry, "styles", style, basename(path));
  return isPart(path) && existsSync(at) && !readFileSync(at, "utf8").includes(WRITTEN) ? at : undefined;
}

/** The modules a style restyles: its own copies, their own hooks, or a module they import. */
function restyledSet(style, map) {
  const memo = new Map();
  const visit = (path, stack = new Set()) => {
    if (memo.has(path)) return memo.get(path);
    if (stack.has(path)) return false;
    stack.add(path);
    const code = readFileSync(path, "utf8");
    let yes = Boolean(ownCopy(style, path)) || [...hooksOf(code, path)].some((hook) => map[hook]);
    for (const spec of importsOf(code)) {
      const target = resolve(spec, path);
      if (target && isPart(target) && visit(target, stack)) yes = true;
    }
    stack.delete(path);
    memo.set(path, yes);
    return yes;
  };
  return visit;
}

/** Where a module's copy goes, and how its copies import it. */
function copyOf(style, path) {
  if (path.startsWith(registry))
    return { path: join(registry, "styles", style, basename(path)), spec: `@/registry/styles/${style}/${basename(path).replace(/\.tsx?$/, "")}` };
  return { path: join(src, "styles", style, basename(path)), spec: undefined };
}

const written = new Map();
for (const [style, block] of Object.entries(STYLES)) {
  const map = readStyle(style);
  const restyled = restyledSet(style, map);
  const blockDir = join(registry, "blocks", block);
  // and the parts a style's own scene imports as the style's copies
  const own = join(src, "styles", style);
  const sceneImports = (existsSync(own) ? readdirSync(own) : [])
    .map((f) => join(own, f))
    .filter((f) => /\.tsx?$/.test(f) && !readFileSync(f, "utf8").includes(WRITTEN))
    .flatMap((f) => importsOf(readFileSync(f, "utf8")))
    .filter((spec) => spec.startsWith(`@/registry/styles/${style}/`))
    .map((spec) => file(join(registry, spec.slice(`@/registry/styles/${style}/`.length))))
    .filter(Boolean);
  const roots = [
    ...readdirSync(blockDir)
      .filter((f) => /\.tsx?$/.test(f))
      .map((f) => join(blockDir, f)),
    ...SHOWN_IN.map((f) => join(src, f)),
    ...sceneImports,
  ];
  // a root is copied when anything it reaches is restyled; a part, when it is restyled
  const copied = new Set();
  const queue = [...roots];
  while (queue.length) {
    const path = queue.pop();
    const isRoot = roots.includes(path);
    // what shows the style is always its own copy, so the gallery and the scenes import one place
    if (copied.has(path) || !(isRoot || restyled(path))) continue;
    copied.add(path);
    for (const spec of importsOf(readFileSync(path, "utf8"))) {
      const target = resolve(spec, path);
      if (!target || !/\.tsx?$/.test(target) || target.startsWith(join(registry, "styles"))) continue;
      if (target.startsWith(blockDir) || (isPart(target) && restyled(target))) queue.push(target);
    }
  }
  for (const path of copied) {
    if (ownCopy(style, path)) continue;
    const to = copyOf(style, path);
    let code = readFileSync(path, "utf8");
    if (!path.startsWith(blockDir)) code = applyStyle(code, map, path);
    code = code
      .replace(IMPORT, (_, head, spec, tail) => head + importFrom(spec, path, to.path) + tail)
      .replace(SIDE_IMPORT, (_, head, spec, tail) => head + importFrom(spec, path, to.path) + tail);
    const origin = relative(demo, path);
    const header = `// ${style}'s copy of ${origin}, written by \`npm run build:styles\` from it and registry/styles/${style}.ts: edit those.\n`;
    written.set(to.path, header + code);
  }
  function importFrom(spec, from, at) {
    const target = resolve(spec, from) ?? (spec.startsWith(".") && existsSync(join(dirname(from), spec)) ? join(dirname(from), spec) : undefined);
    if (!target) return spec;
    if (copied.has(target)) {
      const c = copyOf(style, target);
      return c.spec ?? `./${relative(dirname(at), c.path).replace(/\.tsx?$/, "")}`.replace(/^\.\/\.\.\//, "../");
    }
    if (!spec.startsWith(".")) return spec;
    // a relative import from the copy's place: the registry's by its alias, the site's by its path
    if (target.startsWith(registry)) return `@/registry/${relative(registry, target).replace(/\.tsx?$/, "")}`;
    const rel = relative(dirname(at), target).replace(/(\/index)?\.tsx?$/, "");
    return rel.startsWith(".") ? rel : `./${rel}`;
  }
}

// every copy, and none besides
const dirs = Object.keys(STYLES).flatMap((style) => [join(registry, "styles", style), join(src, "styles", style)]);
const stale = [];
for (const dir of dirs) {
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir)) {
    const path = join(dir, f);
    if (!/\.tsx?$/.test(f) || !readFileSync(path, "utf8").includes(WRITTEN)) continue;
    if (!written.has(path)) stale.push(path);
  }
}
const changed = [...written].filter(([path, code]) => !existsSync(path) || readFileSync(path, "utf8") !== code).map(([path]) => path);
if (check) {
  if (changed.length || stale.length) {
    console.error(`The styles' copies are out of date: run \`npm run build:styles\`\n  ${[...changed, ...stale].map((p) => relative(demo, p)).join("\n  ")}`);
    process.exit(1);
  }
} else {
  for (const path of stale) rmSync(path);
  for (const [path, code] of written) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, code);
  }
  console.log(`wrote ${written.size} copies for ${Object.keys(STYLES).length} styles`);
}
