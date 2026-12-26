import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import semver from "semver";
import { installs, registryItems } from "./installs.mjs";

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
// each of its items from where shadcn puts it (installs.mjs).
const packageOf = (spec) => spec.split("/", spec.startsWith("@") ? 2 : 1).join("/");
const ours = new Set(registryItems.map((item) => item.name));
/** The item an `@/` import needs, or why it can't resolve once installed. */
function itemAt(spec) {
  const item = installs.get(spec)?.item;
  if (item) return { item };
  // shadcn's own items: `@/components/ui/button`, `@/lib/utils`.
  const name = spec.split("/").pop();
  if (/^@\/(components\/ui|lib)\/[^/]+$/.test(spec) && !ours.has(name)) return { item: name };
  const where = [...installs].find(([, at]) => at.item === name)?.[0];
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

/**
 * A stylesheet as a registry item's `css`, which `shadcn add` writes into the app's CSS file itself:
 * each rule by its selector, each at-rule by its name and prelude, a declaration by its property.
 * shadcn writes an at-rule's contents only as rules, so one holding declarations of its own
 * (`@counter-style`, `@font-face`) can't be written, and fails here.
 */
function cssOf(file) {
  const into = (container, at) => {
    const out = {};
    const merge = (key, value) => (out[key] = typeof value === "object" ? { ...out[key], ...value } : value);
    for (const node of container.nodes ?? []) {
      if (node.type === "decl") {
        if (container.type === "atrule" && container.name !== "keyframes") throw new Error(`${at}: shadcn can't write @${container.name}'s declarations`);
        merge(node.prop, `${node.value}${node.important ? " !important" : ""}`);
      } else if (node.type === "rule") merge(node.selector.replace(/\s+/g, " "), into(node, at));
      else if (node.type === "atrule") merge(`@${node.name} ${node.params}`, into(node, at));
    }
    return out;
  };
  return into(postcss.parse(readFileSync(file, "utf8")), relative(demo, file));
}
// An item's rules are in registry/<item>.css, beside its source, after the imports registry.json gives it.
const itemCss = (item) => {
  const file = join(demo, "registry", `${item.name}.css`);
  return existsSync(file) ? { css: { ...item.css, ...cssOf(file) } } : {};
};

const out = join(demo, "public/r");
const tmp = mkdtempSync(join(tmpdir(), "editor-registry-"));
try {
  execFileSync(join(root, "node_modules/.bin/shadcn"), ["build", "registry.json", "--output", tmp], { cwd: demo, stdio: "inherit" });
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const item = (i) => ({ ...i, ...(i.dependencies && { dependencies: i.dependencies.map(pin) }), ...itemCss(i) });
  for (const file of readdirSync(tmp)) {
    const data = json(join(tmp, file));
    writeFileSync(join(out, file), `${JSON.stringify(file === "registry.json" ? { ...data, items: data.items.map(item) } : item(data), null, 2)}\n`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

// Each registry style, as shadcn serves its own (`/r/styles/new-york/button.json`): every item
// again, with the style's copy of each file it restyles (build-styles.mjs). A copy imports the
// style's other copies from the registry's folder; installed, each is where its item puts it.
const installedAt = new Map([...installs].map(([at, { source }]) => [source.replace(/\.(tsx?|css)$/, ""), at]));
const styles = readdirSync(join(demo, "registry/styles"), { withFileTypes: true }).filter((entry) => entry.isDirectory());
for (const { name: style } of styles) {
  const copies = join(demo, "registry/styles", style);
  const installed = (spec) => {
    const at = spec.startsWith(`@/registry/styles/${style}/`)
      ? join(demo, "registry", spec.slice(`@/registry/styles/${style}/`.length))
      : spec.startsWith("@/registry/")
        ? join(demo, "registry", spec.slice("@/registry/".length))
        : undefined;
    if (!at) return spec;
    const found =
      installedAt.get(at.replace(/\.(tsx?|css)$/, "")) ??
      [...installedAt].find(([source]) => source.endsWith(`/${basename(at).replace(/\.(tsx?|css)$/, "")}`))?.[1];
    if (!found) throw new Error(`styles/${style}: no item installs ${spec}`);
    return found + (/\.css$/.test(spec) ? ".css" : "");
  };
  mkdirSync(join(out, "styles", style), { recursive: true });
  for (const file of readdirSync(out)) {
    if (file === "registry.json" || !file.endsWith(".json")) continue;
    const data = json(join(out, file));
    const files = (data.files ?? []).map((f) => {
      const copy = join(copies, basename(f.path));
      if (!/\.tsx?$/.test(f.path) || !existsSync(copy)) return f;
      const content = readFileSync(copy, "utf8").replace(/(from\s+"|import\s+")(@\/registry\/[^"]+)(")/g, (_, pre, spec, post) => pre + installed(spec) + post);
      return { ...f, content };
    });
    writeFileSync(join(out, "styles", style, file), `${JSON.stringify({ ...data, files }, null, 2)}\n`);
  }
}
