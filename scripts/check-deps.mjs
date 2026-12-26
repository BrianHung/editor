// Fails where a package depends on one above it. The layers, from the bottom up:
//
//   0  core
//   1  markdown, react                 on core
//   2  extensions                      on those
//   3  feature packages                on those, and on other features without a cycle
//   4  basic                           on any of them
//   5  test-utils                      on any of them, for the editors tests build
//
// A dependency is an entry in `dependencies` or `peerDependencies`, or an `@editor-components/*`
// import in `src`. `devDependencies` are free: a package's tests may build an editor from anything.
// An import in `src` of a package the manifest doesn't list is refused too. A private package
// (react-internal) is the exception: it is never published, so a package that imports it lists it in
// `devDependencies` only, and its build bundles it.
//
// No source or test, here or in the apps, imports a path another package doesn't export: one its
// `exports` doesn't map, or, without `exports`, one inside its build output. Such a path is the
// package's private layout, free to move in any release.
//
// @handlewithcare/react-prosemirror reaches into EditorView's internals, so each of its releases
// peers on exactly one prosemirror-view. A package that depends on it names that release exactly, so
// its next one can't arrive asking for another prosemirror-view, and a peer range of ours (a range,
// as check-pack wants) takes the release and its prosemirror-view.
//
// An app must end up with one copy of each ProseMirror core package (and of react-prosemirror): a
// second prosemirror-view breaks node views and `instanceof` across the two. So a published package
// peers on them, as ProseMirror's own packages and react-prosemirror do, never lists them in
// `dependencies`, and the workspace's lockfile resolves each to one version.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import semver from "semver";

const repo = fileURLToPath(new URL("..", import.meta.url));
const LAYERS = { core: 0, "react-internal": 0, markdown: 1, react: 1, extensions: 2, basic: 4, "test-utils": 5 };
const FEATURE = 3;
const layerOf = (name) => LAYERS[name] ?? FEATURE;
const SCOPE = "@editor-components/";

const packages = new Map();
for (const dir of readdirSync(join(repo, "packages"))) {
  const file = join(repo, "packages", dir, "package.json");
  if (!existsSync(file)) continue;
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  const declared = new Set(
    Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies })
      .filter((d) => d.startsWith(SCOPE))
      .map((d) => d.slice(SCOPE.length)),
  );
  const bundled = new Set(
    Object.keys(manifest.devDependencies ?? {})
      .filter((d) => d.startsWith(SCOPE))
      .map((d) => d.slice(SCOPE.length)),
  );
  packages.set(dir, { declared, bundled, private: !!manifest.private, imported: new Map() });
}

const sources = execFileSync("git", ["ls-files", "packages/*/src/**.ts", "packages/*/src/**.tsx"], { cwd: repo, encoding: "utf8" })
  .split("\n")
  .filter((f) => /\.tsx?$/.test(f));
const IMPORT = /(?:from\s+|import\s*\(\s*|import\s+)["']@editor-components\/([\w-]+)/g;
for (const file of sources) {
  const own = file.split("/")[1];
  const pkg = packages.get(own);
  if (!pkg) continue;
  for (const [, name] of readFileSync(join(repo, file), "utf8").matchAll(IMPORT)) {
    if (name !== own && !pkg.imported.has(name)) pkg.imported.set(name, file);
  }
}

const problems = [];
for (const [name, { declared, bundled, imported }] of packages) {
  for (const dep of new Set([...declared, ...imported.keys()])) {
    const where = imported.get(dep) ?? `packages/${name}/package.json`;
    if (layerOf(dep) > layerOf(name) || (layerOf(dep) === layerOf(name) && layerOf(name) !== FEATURE))
      problems.push(`${where}: ${name} (layer ${layerOf(name)}) depends on ${dep} (layer ${layerOf(dep)})`);
    const hidden = packages.get(dep)?.private && !packages.get(name)?.private;
    if (hidden && declared.has(dep))
      problems.push(`packages/${name}/package.json: lists the private ${SCOPE}${dep} as a dependency; it is bundled, so list it in devDependencies`);
    else if (imported.has(dep) && !(hidden ? bundled.has(dep) : declared.has(dep)))
      problems.push(`${where}: imports ${SCOPE}${dep}, which ${name}'s package.json doesn't list${hidden ? " in devDependencies" : ""}`);
  }
}

const PRIVATE_DIRS = /^(dist|lib|build|src|esm|cjs|internal)(\/|$)/;
const manifests = new Map();
/** The manifest of `name` as `file` resolves it, from the nearest node_modules up. */
function manifestFor(file, name) {
  for (let dir = dirname(join(repo, file)); ; dir = dirname(dir)) {
    const path = join(dir, "node_modules", name, "package.json");
    if (!manifests.has(path)) manifests.set(path, existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null);
    if (manifests.get(path)) return manifests.get(path);
    if (dir === dirname(dir)) return null;
  }
}
function exported(manifest, subpath) {
  const { exports } = manifest;
  if (exports == null) return !PRIVATE_DIRS.test(subpath);
  if (typeof exports === "string" || Array.isArray(exports) || !Object.keys(exports).some((k) => k.startsWith("."))) return false;
  const key = `./${subpath}`;
  return Object.entries(exports).some(([pattern, target]) => {
    if (target === null) return false;
    if (!pattern.includes("*")) return pattern === key;
    const [head, tail] = pattern.split("*");
    return key.length >= head.length + tail.length && key.startsWith(head) && key.endsWith(tail);
  });
}
const SPECIFIER = /(?:from\s+|import\s*\(\s*|import\s+|export\s+\*\s+from\s+)["']((?:@[\w.-]+\/)?\w[\w.-]*)\/([^"']+)["']/g;
const everywhere = execFileSync("git", ["ls-files", "packages/*/src/**", "packages/*/test/**", "apps/*/src/**", "apps/*/test/**", "apps/*/e2e/**"], {
  cwd: repo,
  encoding: "utf8",
})
  .split("\n")
  .filter((f) => /\.(tsx?|mts|mjs|js)$/.test(f));
for (const file of everywhere) {
  for (const [, name, subpath] of readFileSync(join(repo, file), "utf8").matchAll(SPECIFIER)) {
    const manifest = manifestFor(file, name);
    if (manifest && !exported(manifest, subpath)) problems.push(`${file}: imports ${name}/${subpath}, which ${name} doesn't export`);
  }
}

const REACT_PM = "@handlewithcare/react-prosemirror";
const reactPm = JSON.parse(readFileSync(join(repo, "node_modules", REACT_PM, "package.json"), "utf8"));
const view = reactPm.peerDependencies["prosemirror-view"];
for (const dir of [...packages.keys()].map((name) => `packages/${name}`).concat("apps/demo", "apps/site")) {
  const file = join(repo, dir, "package.json");
  if (!existsSync(file)) continue;
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  for (const field of ["dependencies", "peerDependencies", "devDependencies"]) {
    const deps = manifest[field] ?? {};
    // A peer is a range (check-pack), one that takes the release; an installed one is the release.
    const fits = (range, version) => (field === "peerDependencies" ? semver.satisfies(version, range) : range === version);
    if (REACT_PM in deps && !fits(deps[REACT_PM], reactPm.version))
      problems.push(`${dir}/package.json: ${field} has ${REACT_PM}@${deps[REACT_PM]}; it must be ${reactPm.version}`);
    if ("prosemirror-view" in deps && !fits(deps["prosemirror-view"], view))
      problems.push(`${dir}/package.json: ${field} has prosemirror-view@${deps["prosemirror-view"]}; ${REACT_PM}@${reactPm.version} needs exactly ${view}`);
  }
}

const SINGLETONS = ["prosemirror-model", "prosemirror-state", "prosemirror-transform", "prosemirror-view", REACT_PM];
for (const name of packages.keys()) {
  const manifest = JSON.parse(readFileSync(join(repo, "packages", name, "package.json"), "utf8"));
  if (manifest.private) continue;
  for (const dep of SINGLETONS.filter((single) => single in (manifest.dependencies ?? {})))
    problems.push(`packages/${name}/package.json: dependencies has ${dep}; a published package peers on it, so the app has one copy`);
}
const resolved = new Map();
for (const [path, entry] of Object.entries(JSON.parse(readFileSync(join(repo, "package-lock.json"), "utf8")).packages)) {
  const dep = SINGLETONS.find((name) => path === `node_modules/${name}` || path.endsWith(`/node_modules/${name}`));
  if (dep && entry.version) resolved.set(dep, (resolved.get(dep) ?? new Set()).add(entry.version));
}
for (const [dep, versions] of resolved)
  if (versions.size > 1) problems.push(`package-lock.json: ${dep} resolves to ${[...versions].join(", ")}; it must resolve to one version`);

// Cycles among features: a depth-first walk over what each depends on.
const edges = (name) => {
  const pkg = packages.get(name);
  return pkg ? [...new Set([...pkg.declared, ...pkg.imported.keys()])].filter((d) => layerOf(d) === FEATURE) : [];
};
const done = new Set();
const walk = (name, path) => {
  if (path.includes(name)) return problems.push(`a cycle: ${[...path.slice(path.indexOf(name)), name].join(" → ")}`);
  if (done.has(name)) return;
  for (const dep of edges(name)) walk(dep, [...path, name]);
  done.add(name);
};
for (const name of packages.keys()) if (layerOf(name) === FEATURE) walk(name, []);

if (problems.length) {
  console.error(`Packages depend on ones above them or on private paths (scripts/check-deps.mjs):\n${problems.map((p) => `  ${p}`).join("\n")}`);
  process.exit(1);
}
