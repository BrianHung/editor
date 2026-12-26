// Fails if an item of the shadcn registry (apps/demo/public/r) depends on a version an npm registry
// can't give, so `shadcn add` would fail to install it:
//
//   node scripts/check-registry-versions.mjs [--registry <url>] [--strict]
//
// A preview deploy, before a release is on npm, sets EDITOR_PREVIEW_DEPLOY=1: the strict run then
// warns instead of failing, so the sites can show unreleased work. It is set per deploy, never in a
// config, so a release deploy still fails on an unpublished pin.
//
// npm's own registry by default. With `--strict` an unpublished version fails, since `shadcn add`
// would fail for everyone: every deploy runs it so, as its wrangler config's build step, which
// `wrangler deploy` runs first however it is called. `npm run check:registry` only warns, since
// between releases the pin is ahead of npm on purpose, and that mustn't turn the build red; it
// fails, though, on a wrangler config without that build step, so a new deploy target can't skip it.
// check-install.mjs runs it against its local registry of this release's tarballs.
import { existsSync, readdirSync, readFileSync } from "node:fs";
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

/** The gate every deploy's wrangler config runs as its build step. */
export const GATE = "node ../../scripts/check-registry-versions.mjs --strict";

/** Each app's wrangler config whose build step isn't the gate. */
export function ungated() {
  const apps = join(root, "apps");
  return readdirSync(apps)
    .map((app) => join(apps, app, "wrangler.jsonc"))
    .filter((file) => existsSync(file))
    .filter((file) => !readFileSync(file, "utf8").includes(`"command": "${GATE}"`))
    .map((file) => file.slice(root.length + 1));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const loose = ungated();
  if (loose.length) {
    console.error(`These deploy without the release gate; give each \`"build": { "command": "${GATE}" }\`:\n  ${loose.join("\n  ")}`);
    process.exit(1);
  }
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
    if (strict && process.env.EDITOR_PREVIEW_DEPLOY === "1") {
      console.warn(`PREVIEW DEPLOY: ${message}\nDeploying anyway, as EDITOR_PREVIEW_DEPLOY=1 asks.`);
      process.exit(0);
    }
    if (strict) {
      console.error(message);
      process.exit(1);
    }
    console.warn(`warning: ${message}\nPublish them, or pin what is published, before the site deploys (npm run check:release-ready fails on this).`);
    process.exit(0);
  }
  console.log(`Every version the registry's items depend on is on ${registry ?? "npm"}.`);
}
