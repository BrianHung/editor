// Fails if an item of the shadcn registry (apps/demo/public/r) depends on a version an npm registry
// can't give, so `shadcn add` would fail to install it:
//
//   node scripts/check-registry-versions.mjs [--registry <url>] [--strict]
//
// npm's own registry by default. With `--strict` an unpublished version fails, since `shadcn add`
// would fail for everyone: the site's deploy and CI's "Release readiness" job (`npm run
// check:release-ready`) run it so. `npm run check:registry` only warns, since between releases
// the pin is ahead of npm on purpose, and that mustn't turn the build red.
// check-install.mjs runs it against its local registry of this release's tarballs.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import semver from "semver";
import { root } from "./manifest.mjs";

const served = join(root, "apps/demo/public/r");

/** `@scope/name@range` as its name and range; a bare name is any version. */
const parse = (dep) => {
  const at = dep.lastIndexOf("@");
  return at > 0 ? [dep.slice(0, at), dep.slice(at + 1)] : [dep, "*"];
};

/** Each dependency the registry's items name, as `name@range`, that `registry` has no version for. */
export async function unresolvable(registry = "https://registry.npmjs.org") {
  const deps = new Set(
    readdirSync(served)
      .filter((file) => file.endsWith(".json") && file !== "registry.json")
      .flatMap((file) => JSON.parse(readFileSync(join(served, file), "utf8")).dependencies ?? []),
  );
  const versions = new Map();
  const missing = [];
  for (const dep of [...deps].sort()) {
    const [name, range] = parse(dep);
    if (!versions.has(name)) {
      const res = await fetch(`${registry.replace(/\/$/, "")}/${name.replace("/", "%2f")}`, { headers: { accept: "application/vnd.npm.install-v1+json" } });
      versions.set(name, res.ok ? Object.keys((await res.json()).versions ?? {}) : []);
    }
    if (!semver.maxSatisfying(versions.get(name), range, { includePrerelease: true })) missing.push(dep);
  }
  return missing;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf("--registry");
  const registry = at > 0 ? process.argv[at + 1] : undefined;
  const strict = process.argv.includes("--strict");
  const missing = await unresolvable(registry).catch((error) => {
    // Offline, a machine can't tell; a strict run must.
    if (strict) throw error;
    console.warn(`Couldn't reach ${registry ?? "npm"} to check the registry's versions: ${error.message}`);
    process.exit(0);
  });
  if (missing.length) {
    const message = `The registry's items depend on versions ${registry ?? "npm"} doesn't have, so \`shadcn add\` fails:\n  ${missing.join("\n  ")}`;
    if (strict) {
      console.error(message);
      process.exit(1);
    }
    console.warn(`warning: ${message}\nPublish them, or pin what is published, before the site deploys (npm run check:release-ready fails on this).`);
    process.exit(0);
  }
  console.log(`Every version the registry's items depend on is on ${registry ?? "npm"}.`);
}
