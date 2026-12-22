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

// Each item declares what its files import, so `npx shadcn add` installs all of it, and imports
// each of its items where shadcn puts it: a part (`registry:ui`) in `components/ui`, a block or
// component in `components`, a library in `lib`, a file at its target. An import of the right item
// from the wrong folder builds here, where every file sits in `registry/`, and fails in an app.
const packageOf = (spec) => spec.split("/", spec.startsWith("@") ? 2 : 1).join("/");
const FOLDERS = { "registry:ui": "components/ui", "registry:component": "components", "registry:block": "components", "registry:lib": "lib", "registry:hook": "hooks" };
const registryItems = json(join(demo, "registry.json")).items;
/** `@/components/ui/editor-menu` → `editor-menu`: which of our items puts a file there. */
const installs = new Map(
  registryItems.flatMap((item) =>
    item.files.map((file) => {
      const at = file.target ? file.target.replace(/^@?components\//, "components/") : `${FOLDERS[file.type]}/${file.path.split("/").pop()}`;
      return [`@/${at.replace(/\.(tsx?|css)$/, "")}`, item.name];
    }),
  ),
);
const ours = new Set(registryItems.map((item) => item.name));
/** The item an `@/` import needs, or why it can't resolve once installed. */
function itemAt(spec) {
  const item = installs.get(spec);
  if (item) return { item };
  // shadcn's own items: `@/components/ui/button`, `@/lib/utils`.
  const name = spec.split("/").pop();
  if (/^@\/(components\/ui|lib)\/[^/]+$/.test(spec) && !ours.has(name)) return { item: name };
  const where = [...installs].find(([, item]) => item === name)?.[0];
  return { wrong: where ? `@editor/${name} installs at ${where}` : "no item installs it" };
}
const undeclared = registryItems.flatMap((item) => {
  const deps = new Set((item.dependencies ?? []).map((dep) => dep.replace(/(?<=.)@[^/]*$/, "")));
  const items = new Set((item.registryDependencies ?? []).map((dep) => dep.replace(NAMESPACE, "")));
  const imports = item.files.flatMap((file) => [...readFileSync(join(demo, file.path), "utf8").matchAll(/^import [^;]*?from "([^"]+)"/gms)].map((m) => m[1]));
  return imports.flatMap((spec) => {
    if (spec.startsWith(".") || ["react", "react-dom"].includes(spec)) return [];
    if (!spec.startsWith("@/")) return deps.has(packageOf(spec)) ? [] : [`${item.name}: ${packageOf(spec)}`];
    const need = itemAt(spec);
    if (need.wrong) return [`${item.name}: ${spec}, but ${need.wrong}`];
    return need.item === item.name || items.has(need.item) ? [] : [`${item.name}: ${need.item}`];
  });
});
if (undeclared.length) throw new Error(`registry.json: these items' imports won't resolve once installed:\n  ${[...new Set(undeclared)].join("\n  ")}`);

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
