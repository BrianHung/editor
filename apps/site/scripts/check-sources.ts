// Every file of apps/demo the docs render is one the site's Tailwind scans: its globals.css's
// `@source` lines name the demo's folders by hand, so a page that comes to import a part from a folder
// not on the list (a shadcn component of the demo's, `components/ui/select.tsx`) renders with its
// classes missing. Walks the imports from the site's pages and sources as next.config.ts resolves them
// (alias.ts), and fails naming each file of the demo's that no `@source` covers.
//
//   node apps/site/scripts/check-sources.ts
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { alias, demo } from "../alias.ts";

const site = fileURLToPath(new URL("..", import.meta.url));
const css = join(site, "src/app/globals.css");
const sources = [...readFileSync(css, "utf8").matchAll(/^@source\s+"([^"]+)";/gm)].map((m) => resolve(dirname(css), m[1]));

const EXTENSIONS = ["", ".tsx", ".ts", ".jsx", ".js", ".mdx", "/index.tsx", "/index.ts"];
const fileOf = (base: string) => EXTENSIONS.map((e) => base + e).find((f) => existsSync(f) && statSync(f).isFile());
const IMPORT = /(?:^|[\s;])(?:import|export)\s[^;]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|^import\s+["']([^"']+)["']/gm;

function resolveSpec(spec: string, from: string): string | undefined {
  // `?raw` is the file's text, shown as code, not rendered
  if (spec.includes("?")) return undefined;
  if (spec.startsWith(".")) return fileOf(resolve(dirname(from), spec));
  if (spec.startsWith("@/")) {
    const target = alias(spec);
    return target ? fileOf(target) : undefined;
  }
  return undefined;
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" || entry.name.startsWith(".") ? [] : walk(path);
    return /\.(tsx?|mdx)$/.test(entry.name) ? [path] : [];
  });
}

const seen = new Set<string>();
const queue = [...walk(join(site, "src")), ...walk(join(site, "content"))];
while (queue.length) {
  const file = queue.pop() as string;
  if (seen.has(file)) continue;
  seen.add(file);
  for (const m of readFileSync(file, "utf8").matchAll(IMPORT)) {
    const target = resolveSpec(m[1] ?? m[2] ?? m[3], file);
    if (target && !target.includes("/node_modules/") && !seen.has(target)) queue.push(target);
  }
}

const covered = (file: string) => sources.some((dir) => !relative(dir, file).startsWith(".."));
const missing = [...seen].filter((f) => f.startsWith(demo) && /\.(tsx?|jsx?)$/.test(f) && !covered(f)).sort();
if (missing.length) {
  console.error(
    `check-sources: the docs render files of apps/demo that no @source in apps/site/src/app/globals.css covers, so their classes have no rules:\n  ${missing.map((f) => relative(site, f)).join("\n  ")}`,
  );
  process.exit(1);
}
console.log(`check-sources: the ${[...seen].filter((f) => f.startsWith(demo)).length} files of apps/demo the docs render are all under an @source.`);
