// What a package's manifest says once published. Inside the repository, the `@editor-components/source`
// export condition points TypeScript, Vitest and Vite at each package's sources; the tarballs don't
// include `src` (bar CSS), so the condition is removed and every entry, and every `#internal` import,
// resolves to `dist`.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const SOURCE_CONDITION = "@editor-components/source";
export const root = fileURLToPath(new URL("..", import.meta.url));

function strip(value) {
  if (Array.isArray(value)) return value.map(strip);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key !== SOURCE_CONDITION)
      .map(([key, entry]) => [key, strip(entry)]),
  );
}

/** The manifest as it is published: exports and package-private imports (`#internal`) without the source condition. */
export const publishedManifest = (manifest) => ({
  ...manifest,
  ...(manifest.exports ? { exports: strip(manifest.exports) } : {}),
  ...(manifest.imports ? { imports: strip(manifest.imports) } : {}),
});

/** Every package that is published: `{ dir, file, manifest }`, in folder order. */
export function publicPackages() {
  return readdirSync(join(root, "packages"))
    .map((name) => ({ dir: join(root, "packages", name), file: join(root, "packages", name, "package.json") }))
    .filter(({ file }) => existsSync(file))
    .map((pkg) => ({ ...pkg, manifest: JSON.parse(readFileSync(pkg.file, "utf8")) }))
    .filter(({ manifest }) => !manifest.private);
}
