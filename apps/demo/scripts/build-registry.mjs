import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// shadcn's build, then each item pinned to this release of the packages. The site serves public/r;
// @editor-components/react ships r/ for jsDelivr, so `npx shadcn add` works without the site.
const demo = fileURLToPath(new URL("..", import.meta.url));
const root = join(demo, "../..");
const json = (file) => JSON.parse(readFileSync(file, "utf8"));
const versions = Object.fromEntries(
  [
    "core",
    "extensions",
    "code-block",
    "code-highlights",
    "table",
    "math",
    "media",
    "image",
    "video",
    "embed",
    "columns",
    "mentions",
    "find",
    "emoji",
    "autocomplete",
    "react",
    "toolbar",
    "link-popover",
    "block-handle",
    "block-ids",
    "toc",
  ]
    .map((dir) => json(join(root, "packages", dir, "package.json")))
    .map((p) => [p.name, p.version]),
);
const SITE = "https://editor-components.brianhung.me/r/";

const OUTPUTS = {
  [join(demo, "public/r")]: SITE,
  [join(root, "packages/react/r")]: `https://cdn.jsdelivr.net/npm/@editor-components/react@${versions["@editor-components/react"]}/r/`,
};

const tmp = mkdtempSync(join(tmpdir(), "editor-registry-"));
try {
  execFileSync(join(root, "node_modules/.bin/shadcn"), ["build", "registry.json", "--output", tmp], { cwd: demo, stdio: "inherit" });
  for (const [out, base] of Object.entries(OUTPUTS)) {
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    const item = (i) => ({
      ...i,
      ...(i.dependencies && { dependencies: i.dependencies.map((dep) => (dep in versions ? `${dep}@${versions[dep]}` : dep)) }),
      ...(i.registryDependencies && { registryDependencies: i.registryDependencies.map((dep) => dep.replace(SITE, base)) }),
    });
    for (const file of readdirSync(tmp)) {
      const data = json(join(tmp, file));
      writeFileSync(join(out, file), `${JSON.stringify(file === "registry.json" ? { ...data, items: data.items.map(item) } : item(data), null, 2)}\n`);
    }
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
