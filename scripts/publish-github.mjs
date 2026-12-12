#!/usr/bin/env node
/*
 * Publish every package to GitHub Packages, privately, for apps that consume the editor before
 * its public release. GitHub Packages scopes must be the owner's, so `@editor-components/<name>`
 * goes out as `@brianhung/editor-components-<name>`, and its dependencies on its siblings (peers too) become
 * `npm:` aliases: the code still imports `@editor-components/*`. A consumer depends on them the
 * same way: `"@editor-components/core": "npm:@brianhung/editor-components-core@<version>"`.
 *
 *   npm run build
 *   NODE_AUTH_TOKEN=$(gh auth token) node scripts/publish-github.mjs [--version 1.0.0-gh.N] [--dry-run]
 *
 * The version defaults to `<package version's major.minor.patch>-gh.<commits on HEAD>`, so each
 * publish from a later commit sorts after the last, and after `1.0.0-alpha.*` (so peer ranges
 * like `^1.0.0-alpha.0` still match). Access is restricted (private).
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { publishedManifest } from "./manifest.mjs";

const REGISTRY = "https://npm.pkg.github.com";
const SCOPE = "@brianhung";
const FROM = "@editor-components/";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const versionArg = args.includes("--version") ? args[args.indexOf("--version") + 1] : undefined;
const only = args.includes("--only") ? args[args.indexOf("--only") + 1].split(",") : undefined;

const root = resolve(import.meta.dirname, "..");
const token = process.env.NODE_AUTH_TOKEN;
if (!token && !dryRun) throw new Error("Set NODE_AUTH_TOKEN (e.g. NODE_AUTH_TOKEN=$(gh auth token)).");

const renamed = (name) => `${SCOPE}/editor-components-${name.slice(FROM.length)}`;

const packages = readdirSync(join(root, "packages"))
  .filter((dir) => existsSync(join(root, "packages", dir, "package.json")))
  .map((dir) => ({ dir: join(root, "packages", dir), json: JSON.parse(readFileSync(join(root, "packages", dir, "package.json"), "utf8")) }))
  .filter(({ json }) => !json.private && json.name.startsWith(FROM))
  .filter(({ json }) => !only || only.includes(json.name.slice(FROM.length)));

const commits = execFileSync("git", ["rev-list", "--count", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const version = versionArg ?? `${packages[0].json.version.split("-")[0]}-gh.${commits}`;
const sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();

const alias = (deps) =>
  deps && Object.fromEntries(Object.entries(deps).map(([name, range]) => [name, name.startsWith(FROM) ? `npm:${renamed(name)}@${version}` : range]));

// A package whose exports point at files the build didn't write must not ship.
execFileSync("node", [join(root, "scripts", "check-exports.mjs")], { cwd: root, stdio: "inherit" });

const staging = mkdtempSync(join(tmpdir(), "editor-gh-"));
const npmrc = join(staging, ".npmrc");
writeFileSync(npmrc, `${SCOPE}:registry=${REGISTRY}\n//npm.pkg.github.com/:_authToken=\${NODE_AUTH_TOKEN}\n`);

try {
  for (const { dir, json } of packages) {
    if (!existsSync(join(dir, "dist"))) throw new Error(`${json.name}: no dist; run npm run build first.`);
    // npm pack picks the files the package ships (its `files`, README, LICENSE), without building again.
    const out = join(staging, json.name.slice(FROM.length));
    mkdirSync(out);
    const [{ filename }] = JSON.parse(execFileSync("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", out], { cwd: dir, encoding: "utf8" }));
    execFileSync("tar", ["-xzf", join(out, filename), "-C", out]);
    const pkg = join(out, "package");
    const manifest = {
      ...publishedManifest(json),
      name: renamed(json.name),
      version,
      description: `${json.description ?? ""} (Private build of ${json.name} at ${sha.slice(0, 7)}.)`.trim(),
      dependencies: alias(json.dependencies),
      optionalDependencies: alias(json.optionalDependencies),
      peerDependencies: alias(json.peerDependencies),
      devDependencies: undefined,
      scripts: undefined,
      publishConfig: { registry: REGISTRY, access: "restricted" },
      gitHead: sha,
    };
    writeFileSync(join(pkg, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    cpSync(npmrc, join(pkg, ".npmrc"));
    const publish = ["publish", "--ignore-scripts", "--registry", REGISTRY, "--access", "restricted", "--tag", "gh"];
    if (dryRun) publish.push("--dry-run");
    console.log(`${manifest.name}@${version}${dryRun ? " (dry run)" : ""}`);
    execFileSync("npm", publish, { cwd: pkg, stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, NODE_AUTH_TOKEN: token ?? "dry-run" } });
  }
  console.log(`\nPublished ${packages.length} packages at ${version}.`);
} finally {
  rmSync(staging, { recursive: true, force: true });
}
