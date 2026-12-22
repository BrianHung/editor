import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import semver from "semver";

// shadcn's build, then each item's packages pinned: ours to this release, the rest to the ranges
// they are built and tested against. The site serves public/r, the one place the registry is
// installed from (as the namespace `@editor` in a project's components.json); it isn't in any npm package.
const demo = fileURLToPath(new URL("..", import.meta.url));
const root = join(demo, "../..");
const json = (file) => JSON.parse(readFileSync(file, "utf8"));
// Every published package, at the version this release has.
const versions = Object.fromEntries(
  readdirSync(join(root, "packages"))
    .map((dir) => json(join(root, "packages", dir, "package.json")))
    .filter((p) => !p.private)
    .map((p) => [p.name, p.version]),
);
// The registry pins ours to the one version a release gives them all (changesets' fixed group), so
// `shadcn add` installs a set built together.
const release = new Set(Object.values(versions));
if (release.size !== 1) throw new Error(`packages/*: a release has one version, but they have ${[...release].join(", ")}`);
// Items name each other in the namespace a project's components.json gives this registry.
const NAMESPACE = "@editor/";

/**
 * Every range for a package someone else publishes: what our packages and the registry's source
 * ask for, and what the packages those depend on ask of it as peers. A registry item names the
 * narrowest, so a second `shadcn add` doesn't find the first one's install too new (prosemirror-view,
 * which @handlewithcare/react-prosemirror peers on exactly). A package that peers on another
 * exactly is named at the version installed here: its next release may ask for another one.
 */
const manifests = [...readdirSync(join(root, "packages")).map((dir) => json(join(root, "packages", dir, "package.json"))), json(join(demo, "package.json"))];
const ranges = new Map();
const exact = new Map();
function want(name, range, by) {
  if (!(name in versions)) ranges.set(name, [...(ranges.get(name) ?? []), { range, by }]);
}
for (const m of manifests) for (const [name, range] of Object.entries({ ...m.dependencies, ...m.peerDependencies })) want(name, range, m.name);
for (const name of [...ranges.keys()]) {
  const file = join(root, "node_modules", name, "package.json");
  if (!existsSync(file)) continue;
  const { version, peerDependencies = {} } = json(file);
  for (const [peer, range] of Object.entries(peerDependencies)) {
    if (!ranges.has(peer)) continue;
    want(peer, range, name);
    if (semver.valid(range)) exact.set(name, version);
  }
}
/** `name` at the one of its ranges inside every other: `prosemirror-view@1.44.3`. */
function pinned(name) {
  const asked = ranges.get(name);
  if (!asked) throw new Error(`registry.json: no package.json gives a version of ${name}`);
  const narrowest = asked.find(({ range }) => asked.every((other) => semver.subset(range, other.range, { includePrerelease: true })));
  if (!narrowest) throw new Error(`${name}: no version satisfies all of ${asked.map(({ range, by }) => `${range} (${by})`).join(", ")}`);
  return `${name}@${narrowest.range}`;
}
const pin = (dep) => (/(?<=.)@/.test(dep) ? dep : dep in versions ? `${dep}@${versions[dep]}` : exact.has(dep) ? `${dep}@${exact.get(dep)}` : pinned(dep));

// Each item declares what its files import, so `npx shadcn add` installs all of it.
const packageOf = (spec) => spec.split("/", spec.startsWith("@") ? 2 : 1).join("/");
const undeclared = json(join(demo, "registry.json")).items.flatMap((item) => {
  const deps = new Set((item.dependencies ?? []).map((dep) => dep.replace(/(?<=.)@[^/]*$/, "")));
  const items = new Set((item.registryDependencies ?? []).map((dep) => dep.replace(NAMESPACE, "")));
  const imports = item.files.flatMap((file) => [...readFileSync(join(demo, file.path), "utf8").matchAll(/^import [^;]*?from "([^"]+)"/gms)].map((m) => m[1]));
  return (
    imports
      // A part (`@/components/ui/<name>`), a block (`@/components/<name>`) or a library (`@/lib/<name>`) is the registry item of that name.
      .map((spec) => (/^@\/(components|lib)\//.test(spec) ? spec.replace(/^@\/(components\/(ui\/)?|lib\/)/, "") : packageOf(spec)))
      .filter((need) => !["react", "react-dom"].includes(need) && !need.startsWith(".") && !deps.has(need) && !items.has(need))
      .map((need) => `${item.name}: ${need}`)
  );
});
if (undeclared.length) throw new Error(`registry.json leaves out what these items import:\n  ${[...new Set(undeclared)].join("\n  ")}`);

const tmp = mkdtempSync(join(tmpdir(), "editor-registry-"));
try {
  execFileSync(join(root, "node_modules/.bin/shadcn"), ["build", "registry.json", "--output", tmp], { cwd: demo, stdio: "inherit" });
  const out = join(demo, "public/r");
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const item = (i) => ({ ...i, ...(i.dependencies && { dependencies: i.dependencies.map(pin) }) });
  for (const file of readdirSync(tmp)) {
    const data = json(join(tmp, file));
    writeFileSync(join(out, file), `${JSON.stringify(file === "registry.json" ? { ...data, items: data.items.map(item) } : item(data), null, 2)}\n`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
