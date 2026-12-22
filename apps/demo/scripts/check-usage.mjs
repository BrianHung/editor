// Fails when a demo the docs show as code (an `@/pages/…?raw` import in apps/site/content) wouldn't
// compile in a reader's app: each is type-checked with its `@/` imports resolved only as `shadcn add`
// installs them (installs.mjs) and shadcn's own parts, and its packages by their published names.
// A site-only file (`@/styles/kit`) or a registry file imported from the wrong folder fails here.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { installs } from "./installs.mjs";

const demo = fileURLToPath(new URL("..", import.meta.url));
const root = join(demo, "../..");
const content = join(root, "apps/site/content");

const mdx = (dir) =>
  readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? mdx(join(dir, name)) : name.endsWith(".mdx") ? [join(dir, name)] : []));
const shown = [
  ...new Set(
    mdx(content).flatMap((file) => [...readFileSync(file, "utf8").matchAll(/from "@\/pages\/([^"?]+)\?raw"/g)].map((m) => join(demo, "src/pages", m[1] ?? ""))),
  ),
];

// An app's `@/` paths: the registry's files where they install, shadcn's parts and its `cn`.
const paths = Object.fromEntries([...installs].map(([at, { source }]) => [at, [source]]));
for (const file of readdirSync(join(demo, "src/components/ui")))
  paths[`@/components/ui/${file.replace(/\.tsx?$/, "")}`] ??= [join(demo, "src/components/ui", file)];
paths["@/lib/utils"] = [join(demo, "src/lib/utils.ts")];

const config = ts.getParsedCommandLineOfConfigFile(join(demo, "tsconfig.json"), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
if (!config) throw new Error("apps/demo/tsconfig.json doesn't parse");
const program = ts.createProgram(shown, { ...config.options, paths, baseUrl: undefined, noEmit: true, incremental: false });
const errors = ts
  .getPreEmitDiagnostics(program)
  .filter((d) => d.file && !d.file.fileName.includes("/node_modules/"))
  .map((d) => {
    const { line } = d.file.getLineAndCharacterOfPosition(d.start ?? 0);
    return `${relative(root, d.file.fileName)}:${line + 1}  ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`;
  });
if (errors.length) {
  console.error(`${errors.join("\n")}\n\nThe docs show these demos as code to copy; each must compile in an app with the registry installed.`);
  process.exit(1);
}
console.log(`usage: the ${shown.length} demos the docs show compile as an installed app would`);
