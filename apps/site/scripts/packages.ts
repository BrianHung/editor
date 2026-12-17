// Writes src/docs/packages.ts from packages/*/package.json: the version every package is at and the
// Installation page's Packages table (each public package and its description), so neither is typed
// by hand and a new package or a version bump reaches the docs on the next build.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

type Manifest = { name: string; version: string; description?: string; private?: boolean };

const root = fileURLToPath(new URL("../../../", import.meta.url));

export function manifests(): Manifest[] {
  const dir = join(root, "packages");
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((d) => {
      try {
        return [JSON.parse(readFileSync(join(dir, d.name, "package.json"), "utf8")) as Manifest];
      } catch {
        return [];
      }
    })
    .filter((m) => !m.private && m.name.startsWith("@editor-components/"));
}

// The ones every editor starts from, then the rest by name.
const FIRST = ["core", "react", "extensions", "basic"].map((n) => `@editor-components/${n}`);
const rank = (name: string) => (FIRST.includes(name) ? FIRST.indexOf(name) : FIRST.length);

export function release() {
  const all = manifests().sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
  const versions = new Set(all.map((m) => m.version));
  if (versions.size !== 1) throw new Error(`The packages are at more than one version: ${[...versions].join(", ")}`);
  const missing = all.filter((m) => !m.description?.trim());
  if (missing.length) throw new Error(`No description in package.json: ${missing.map((m) => m.name).join(", ")}`);
  return { version: [...versions][0] as string, packages: all.map((m) => [`\`${m.name}\``, m.description as string]) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { version, packages } = release();
  writeFileSync(
    fileURLToPath(new URL("../src/docs/packages.ts", import.meta.url)),
    `// Written by scripts/packages.ts from packages/*/package.json. Don't edit.\n\n` +
      `/** The version every @editor-components package is at. */\nexport const version = ${JSON.stringify(version)};\n\n` +
      `/** Each public package and its description. */\nexport const packages: string[][] = ${JSON.stringify(packages, null, 2)};\n`,
  );
  console.log(`src/docs/packages.ts: ${packages.length} packages at ${version}`);
}
