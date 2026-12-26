// Each page's code imports only what that page installs. A page that installs something (a
// `<PackageManagers install>` line, a `shadcn add`, a Manual tab's `<RegistryInstall>`) gives a reader
// those packages and registry items, with what they bring: a package's dependencies and peers, an
// item's packages, files and the items and shadcn/ui components it builds on. On top of Installation's
// setup, `@editor/init` (the core, the React parts, basicSetup and the text's classes), but for the pages
// in PARTS_ONLY, which use the packages alone. Every import in the page's samples, and in the source
// files it shows (`?raw`), must be one of them, React, or the shown file's own neighbours.
// check-samples.ts type-checks the same code; this holds it to the page.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const site = fileURLToPath(new URL("..", import.meta.url));
const root = join(site, "../..");
const demo = join(root, "apps/demo");
const json = (file: string) => JSON.parse(readFileSync(file, "utf8"));

type Item = { name: string; type: string; dependencies?: string[]; registryDependencies?: string[]; files: { path: string; type: string; target?: string }[] };
const registry = new Map<string, Item>((json(join(demo, "public/r/registry.json")).items as Item[]).map((item) => [item.name, item]));
const packages = new Map<string, { dependencies?: Record<string, string>; peerDependencies?: Record<string, string> }>(
  readdirSync(join(root, "packages")).flatMap((dir) => {
    const file = join(root, "packages", dir, "package.json");
    return existsSync(file) ? [[json(file).name, json(file)]] : [];
  }),
);

// Where shadcn puts an item's file, as an `@/` import names it (apps/demo/scripts/installs.mjs).
const FOLDERS: Record<string, string> = {
  "registry:ui": "components/ui",
  "registry:component": "components",
  "registry:block": "components",
  "registry:lib": "lib",
};
const installedAt = (file: Item["files"][number]) =>
  `@/${(file.target ? file.target.replace(/^@?components\//, "components/") : `${FOLDERS[file.type]}/${file.path.split("/").pop()}`).replace(/\.(tsx?|css)$/, "")}`;
const packageOf = (spec: string) => spec.split("/", spec.startsWith("@") ? 2 : 1).join("/");

/** What a page's installs give its reader: package names and `@/` paths. */
function given(install: string[], items: string[]) {
  const names = new Set<string>(["react", "react-dom"]);
  const paths = new Set<string>();
  const addPackage = (name: string) => {
    if (names.has(name)) return;
    names.add(name);
    const manifest = packages.get(name);
    for (const dep of Object.keys({ ...manifest?.dependencies, ...manifest?.peerDependencies })) addPackage(dep);
  };
  const seen = new Set<string>();
  const addItem = (name: string) => {
    if (seen.has(name)) return;
    seen.add(name);
    const item = registry.get(name);
    if (!item) {
      // shadcn/ui's own: `button` at @/components/ui/button, `utils` at @/lib/utils.
      paths.add(name === "utils" ? "@/lib/utils" : `@/components/ui/${name}`);
      return;
    }
    for (const dep of item.dependencies ?? []) addPackage(dep.replace(/(?<=.)@[^/]*$/, ""));
    for (const file of item.files) paths.add(installedAt(file));
    for (const dep of item.registryDependencies ?? []) addItem(dep.replace("@editor/", ""));
  };
  for (const name of install) addPackage(name);
  for (const name of items) addItem(name);
  return { names, paths };
}

function mdxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? mdxFiles(path) : name.endsWith(".mdx") ? [path] : [];
  });
}

/** The file a page's `@/…?raw` import shows, as the site resolves it. */
const shown = (spec: string) => {
  const rest = spec.replace(/\?raw$/, "").slice(2);
  const [where, ...path] = rest.split("/");
  const base = where === "registry" ? join(demo, "registry") : where === "pages" ? join(demo, "src/pages") : undefined;
  return base && join(base, ...path);
};

/** The pages set up without shadcn/ui: what they install is all they have. */
const PARTS_ONLY = new Set(["unstyled"]);

const IMPORT = /^\s*(?:import|export)\s[^;]*?from\s+"([^"]+)"|^\s*import\s+"([^"]+)"/gm;
let failed = 0;
let checked = 0;
for (const mdx of mdxFiles(join(site, "content"))) {
  const text = readFileSync(mdx, "utf8");
  const install = [...text.matchAll(/<PackageManagers install="([^"]+)"/g)].flatMap((m) => (m[1] ?? "").split(/\s+/).filter((arg) => !arg.startsWith("-")));
  const items = [
    ...[...text.matchAll(/<PackageManagers dlx="shadcn@latest add ([^"]+)"/g)].flatMap((m) =>
      (m[1] ?? "").split(/\s+/).map((name) => name.replace("@editor/", "")),
    ),
    ...[...text.matchAll(/<(?:RegistryInstall|RegistryNeeds) items="([^"]+)"/g)].flatMap((m) => (m[1] ?? "").split(",").map((name) => name.trim())),
  ];
  if (!install.length && !items.length) continue;
  checked++;
  const { names, paths } = given(install, PARTS_ONLY.has(relative(join(site, "content/docs"), mdx).split("/")[0] ?? "") ? items : ["init", ...items]);
  // A guide's steps build their own files (check-samples.ts), which its last step imports.
  for (const m of text.matchAll(/^```tsx?\b[^\n]*\btitle="components\/([^"]+)\.tsx?"/gm)) paths.add(`@/components/${m[1]}`);
  const code = [
    ...[...text.matchAll(/^```tsx?\b[^\n]*\n([\s\S]*?)^```$/gm)].map((m) => ({ where: relative(site, mdx), code: m[1] ?? "" })),
    ...[...text.matchAll(/^import \w+ from "(@\/[^"]+\?raw)";$/gm)].flatMap((m) => {
      const file = shown(m[1] ?? "");
      return file && /\.tsx?$/.test(file) ? [{ where: `${relative(site, mdx)} shows ${relative(root, file)}`, code: readFileSync(file, "utf8") }] : [];
    }),
  ];
  for (const { where, code: source } of code)
    for (const m of source.matchAll(IMPORT)) {
      const spec = m[1] ?? m[2] ?? "";
      if (spec.startsWith(".") || spec.endsWith(".css")) continue;
      const ok = spec.startsWith("@/") ? paths.has(spec) : names.has(packageOf(spec));
      if (!ok) {
        failed++;
        console.error(`${where}  imports ${spec}, which the page doesn't install`);
      }
    }
}

if (failed) {
  console.error(`\n${failed} import${failed === 1 ? "" : "s"} beyond what their page installs`);
  process.exit(1);
}
console.log(`${checked} pages' code imports only what each installs`);
