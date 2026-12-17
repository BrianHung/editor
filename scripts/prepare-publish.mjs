// Readies the packages' manifests for npm, in the release workflow's checkout only (never commit the
// result): each manifest becomes what it is published as (see manifest.mjs).
import { writeFileSync } from "node:fs";
import { publicPackages, publishedManifest } from "./manifest.mjs";

// Publishing happens only in the release workflow, never from someone's machine.
if (process.argv.includes("--publish") && process.env.GITHUB_ACTIONS !== "true") {
  console.error("Packages are published by the Release workflow on GitHub Actions, not locally.");
  process.exit(1);
}

for (const { file, manifest } of publicPackages()) {
  writeFileSync(file, `${JSON.stringify(publishedManifest(manifest), null, 2)}\n`);
  console.log(`${manifest.name}: exports resolve to dist`);
}
