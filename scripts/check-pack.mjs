// Packs every published package as npm would (after `npm run build`), with the manifest it is
// published with, and fails on what shouldn't ship or should and doesn't:
// - a test, a TypeScript source (bar `.d.ts`), anything else under `src/` but CSS, config or scripts;
// - an export, a `#internal` import, `main` or `types` naming a file the tarball lacks, or a JavaScript export without types;
// - a manifest without its license, repository, engines, files or the right `sideEffects`, or with an
//   exact version as a peer range;
// - a CSS export that isn't layered as scripts/css.mjs says (its tarball's copy, linted);
// - anything publint reports as an error or a warning.
// It prints each tarball's size. `--json <file>` also writes the sizes and file lists there.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { publint } from "publint";
import { formatMessage } from "publint/utils";
import { cssExports, lintStylesheet, stylesheets } from "./css.mjs";
import { publicPackages, publishedManifest, SOURCE_CONDITION } from "./manifest.mjs";

const args = process.argv.slice(2);
const jsonOut = args.includes("--json") ? args[args.indexOf("--json") + 1] : undefined;

const SHOULD_NOT_SHIP = [
  [/(^|\/)(test|tests|__tests__|e2e|__fixtures__)\//, "a test"],
  [/\.(test|spec)\.[cm]?[jt]sx?$/, "a test"],
  [/\.[cm]?tsx?$/, "TypeScript source"],
  [/^src\/(?!.*\.css$)/, "a source file"],
  [/^r\//, "the registry, which the docs site serves"],
  [/(^|\/)(tsconfig[^/]*\.json|tsup\.config\.[^/]+|vitest\.config\.[^/]+|biome\.jsonc?)$/, "build config"],
  [/^scripts\//, "a build script"],
];
const isDeclaration = (path) => /\.d\.[cm]?ts$/.test(path);

/** Every file an export condition names, with the conditions that lead to it. */
function targets(value, path = []) {
  if (typeof value === "string") return [{ target: value, path }];
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, entry]) => targets(entry, [...path, key]));
}

const sheets = new Map(stylesheets().map((sheet) => [sheet.path, sheet]));

const staging = mkdtempSync(join(tmpdir(), "editor-pack-"));
const problems = [];
const report = [];

try {
  for (const { dir, manifest: source } of publicPackages()) {
    const name = source.name;
    const problem = (text) => problems.push(`${name}: ${text}`);
    const out = join(staging, basename(dir));
    mkdirSync(out);
    // npm pack picks what ships (`files`, README, LICENSE, package.json) without building again.
    const [packed] = JSON.parse(
      execFileSync("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", out], {
        cwd: dir,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "inherit"],
      }),
    );
    execFileSync("tar", ["-xzf", join(out, packed.filename), "-C", out]);
    const pkg = join(out, "package");
    const manifest = publishedManifest(source);
    writeFileSync(join(pkg, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    const files = packed.files.map((file) => file.path);
    report.push({ name, size: packed.size, unpackedSize: packed.unpackedSize, files });

    for (const file of files) {
      if (isDeclaration(file)) continue;
      const hit = SHOULD_NOT_SHIP.find(([pattern]) => pattern.test(file));
      if (hit) problem(`ships ${file} (${hit[1]})`);
    }

    // Every file the manifest points at is in the tarball.
    const shipped = (target) => existsSync(join(pkg, target));
    for (const { target, path } of targets(manifest.exports)) {
      if (path.includes(SOURCE_CONDITION)) problem(`export ${path.join(" > ")} keeps the source condition`);
      else if (!target.includes("*") && !shipped(target)) problem(`export ${path.join(" > ")} names ${target}, which isn't in the tarball`);
    }
    for (const { target, path } of targets(manifest.imports)) {
      if (path.includes(SOURCE_CONDITION)) problem(`import ${path.join(" > ")} keeps the source condition`);
      else if (!shipped(target)) problem(`import ${path.join(" > ")} names ${target}, which isn't in the tarball`);
    }
    for (const [subpath, entry] of Object.entries(manifest.exports ?? {})) {
      if (typeof entry === "object" && entry.default?.endsWith(".js") && !entry.types) problem(`export ${subpath} has no types`);
    }
    // A package with a root entry names it for tools that predate `exports`; one without (extensions,
    // which is imported a feature at a time) has nothing to name.
    for (const field of manifest.exports?.["."] ? ["main", "types"] : []) {
      if (!manifest[field]) problem(`has no ${field}`);
      else if (!shipped(manifest[field])) problem(`${field} names ${manifest[field]}, which isn't in the tarball`);
    }

    // Each stylesheet, as it ships, is layered (theme.css is Tailwind's `@theme`; katex.css is KaTeX's).
    for (const [subpath, target] of cssExports(manifest)) {
      const sheet = sheets.get(join(dir, target));
      if (!sheet) {
        if (!/(^|\/)(theme|katex)\.css$/.test(target)) problem(`export ${subpath} is a stylesheet scripts/css.mjs doesn't list`);
      } else if (shipped(target)) for (const text of lintStylesheet(readFileSync(join(pkg, target), "utf8"), sheet)) problem(`${subpath} ${text}`);
    }

    // The manifest's own fields.
    if (manifest.license !== "MIT") problem(`license is ${manifest.license}, not MIT`);
    if (!files.includes("LICENSE")) problem("ships no LICENSE");
    if (!files.includes("README.md")) problem("ships no README.md");
    if (manifest.repository?.directory !== `packages/${basename(dir)}`) problem("repository.directory isn't its folder");
    if (!manifest.engines?.node) problem("has no engines.node");
    if (!Array.isArray(manifest.files)) problem("has no files list");
    const css = files.some((file) => file.endsWith(".css"));
    const sideEffects = manifest.sideEffects;
    if (css && !(Array.isArray(sideEffects) && sideEffects.some((glob) => glob.endsWith(".css")))) problem("ships CSS but sideEffects doesn't mark it");
    if (!css && sideEffects !== false) problem("ships no CSS, so sideEffects should be false");
    for (const [peer, range] of Object.entries(manifest.peerDependencies ?? {})) {
      if (/^\d/.test(range) || range === "*") problem(`peer ${peer} is ${range}: give a range`);
    }

    const { messages } = await publint({ pkgDir: pkg, pack: false, strict: true });
    for (const message of messages) {
      if (message.type === "suggestion") continue;
      problem(`publint: ${formatMessage(message, manifest) ?? message.code}`);
    }
  }
} finally {
  rmSync(staging, { recursive: true, force: true });
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} kB`;
for (const { name, size, unpackedSize, files } of report)
  console.log(`${name.padEnd(38)} ${kb(size).padStart(9)} packed ${kb(unpackedSize).padStart(10)} unpacked ${String(files.length).padStart(4)} files`);
console.log(`${"total".padEnd(38)} ${kb(report.reduce((sum, r) => sum + r.size, 0)).padStart(9)} packed`);
if (jsonOut) writeFileSync(jsonOut, `${JSON.stringify(report, null, 2)}\n`);

if (problems.length) {
  console.error(`\nThe tarballs aren't ready:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`\n${report.length} tarballs hold what they should.`);
