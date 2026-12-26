// Fails if package-lock.json disagrees with the workspaces, so that `npm install` would rewrite it
// and `npm ci` refuse it: the lock has an entry for each workspace and no other folder, and each
// entry's version and dependency fields are its package.json's.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { root } from "./manifest.mjs";

const json = (file) => JSON.parse(readFileSync(join(root, file), "utf8"));
const lock = json("package-lock.json").packages;
const FIELDS = ["version", "dependencies", "devDependencies", "optionalDependencies", "peerDependencies", "peerDependenciesMeta"];
// npm leaves out an empty field; the order of keys is not compared.
const same = (a, b) => JSON.stringify(a && Object.keys(a).length ? a : undefined) === JSON.stringify(b && Object.keys(b).length ? b : undefined);
const sorted = (value) => (value && typeof value === "object" ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) : value);

const workspaces = Object.entries(lock)
  .filter(([path, entry]) => path === "" || (!path.includes("node_modules/") && !entry.link))
  .map(([path]) => path);
// The folders package.json's `workspaces` name (`dir` or `dir/*`) that have a manifest.
const declared = json("package.json").workspaces.flatMap((glob) =>
  glob.endsWith("/*") ? readdirSync(join(root, glob.slice(0, -2))).map((name) => `${glob.slice(0, -2)}/${name}`) : [glob],
);
const stale = declared.filter((path) => existsSync(join(root, path, "package.json")) && !lock[path]).map((path) => `${path}: not in the lock`);
stale.push(...workspaces.filter((path) => !existsSync(join(root, path, "package.json"))).map((path) => `${path}: no such workspace`));
for (const path of workspaces.filter((workspace) => existsSync(join(root, workspace, "package.json")))) {
  const manifest = json(join(path, "package.json"));
  for (const field of FIELDS) {
    if (!same(sorted(lock[path][field]), sorted(manifest[field]))) stale.push(`${path || "."}: ${field}`);
  }
}
if (stale.length) {
  console.error(`package-lock.json is out of date with:\n  ${stale.join("\n  ")}\nRun \`npm install\` and commit the lockfile.`);
  process.exit(1);
}
console.log(`package-lock.json matches ${workspaces.length} manifests.`);
