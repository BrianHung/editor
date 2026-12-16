// The install commands the docs show name versions that exist where the docs say to get them:
// - every `@editor-components/<name>@<version>` in the pages, in the registry the site serves
//   (whose pins `shadcn add` and the Manual tabs install) and in the site's own dependencies is a
//   package in packages/ at the one version they are all at (src/docs/packages.ts);
// - while src/docs/release.ts says they aren't published, the pages that start a reader off say so;
// - once it says "npm", npm answers for every package at that version.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { registry } from "../src/docs/release.ts";
import { release } from "./packages.ts";

const site = fileURLToPath(new URL("..", import.meta.url));
const { version, packages } = release();
const names = new Set(packages.map(([name]) => (name as string).slice(1, -1)));
const errors: string[] = [];

function files(dir: string, ext: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path, ext) : name.endsWith(ext) ? [path] : [];
  });
}

const PINNED = /@editor-components\/([a-z0-9-]+)@(\d[\w.+-]*)/g;
const sources = [...files(join(site, "content"), ".mdx"), ...files(join(site, "../demo/public/r"), ".json")];
let pins = 0;
for (const file of sources) {
  for (const [, name, pinned] of readFileSync(file, "utf8").matchAll(PINNED)) {
    pins++;
    const where = relative(site, file);
    if (!names.has(`@editor-components/${name}`)) errors.push(`${where}: @editor-components/${name} is no package in packages/`);
    else if (pinned !== version) errors.push(`${where}: @editor-components/${name}@${pinned}, but the packages are at ${version}`);
  }
}

const manifest = JSON.parse(readFileSync(join(site, "package.json"), "utf8"));
for (const [name, range] of Object.entries<string>({ ...manifest.dependencies, ...manifest.devDependencies })) {
  if (name.startsWith("@editor-components/") && range !== `^${version}`) errors.push(`package.json: ${name} is "${range}", not "^${version}"`);
}

if (!registry) {
  for (const page of ["index.mdx", "docs/installation/index.mdx", "docs/recipes/index.mdx", "docs/registry/index.mdx"]) {
    if (!readFileSync(join(site, "content", page), "utf8").includes("<PreRelease />"))
      errors.push(`content/${page}: tells the reader to install packages that aren't published, without <PreRelease />`);
  }
} else {
  const missing = await Promise.all(
    [...names].map(async (name) => {
      const res = await fetch(`https://registry.npmjs.org/${name.replace("/", "%2f")}/${version}`);
      return res.ok ? [] : [name];
    }),
  );
  for (const name of missing.flat()) errors.push(`src/docs/release.ts says npm, but npm has no ${name}@${version}`);
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`${pins} pinned versions match ${version}; ${registry ? `npm has all ${names.size} packages` : "the starting pages say it's a pre-release"}`);
