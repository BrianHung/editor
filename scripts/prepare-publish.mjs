// Readies the packages' manifests for npm, in the release workflow's checkout only (never commit the
// result). Inside the repository, the `@editor-components/source` export condition points TypeScript,
// Vitest and Vite at each package's sources; the published tarballs don't include `src`, so the
// condition is removed and every entry resolves to `dist`.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const CONDITION = "@editor-components/source";

// Publishing happens only in the release workflow, never from someone's machine.
if (process.argv.includes("--publish") && process.env.GITHUB_ACTIONS !== "true") {
  console.error("Packages are published by the Release workflow on GitHub Actions, not locally.");
  process.exit(1);
}
const root = fileURLToPath(new URL("../packages/", import.meta.url));

function strip(value) {
  if (Array.isArray(value)) return value.map(strip);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key !== CONDITION)
      .map(([key, entry]) => [key, strip(entry)]),
  );
}

for (const dir of readdirSync(root)) {
  const file = join(root, dir, "package.json");
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    continue;
  }
  if (manifest.private || !manifest.exports) continue;
  manifest.exports = strip(manifest.exports);
  writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`${manifest.name}: exports resolve to dist`);
}
