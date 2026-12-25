// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { transformAsync } from "@babel/core";
import stylex from "@stylexjs/babel-plugin";
import { afterAll, expect, test } from "vitest";

// StyleX's compiler, run on the tokens and on the Styling page's sample as an app's build runs it: the
// sample imports `@editor-components/react/tokens.stylex` from node_modules, at the path the published
// package's exports name, so the test fails if the compiler can't follow that import or the sample stops
// compiling.
const root = fileURLToPath(new URL("..", import.meta.url));
const react = join(root, "packages/react");
const app = mkdtempSync(join(tmpdir(), "stylex-"));
afterAll(() => rmSync(app, { recursive: true, force: true }));

const options = { dev: false, runtimeInjection: false, treeshakeCompensation: true, unstable_moduleResolution: { type: "commonJS", rootDir: app } };

async function compile(code: string, filename: string) {
  const result = await transformAsync(code, {
    filename,
    babelrc: false,
    configFile: false,
    presets: [["@babel/preset-typescript", { isTSX: true, allExtensions: true }]],
    plugins: [[stylex, options]],
  });
  const rules = (result?.metadata as { stylex?: unknown[] } | undefined)?.stylex ?? [];
  return { code: result?.code ?? "", css: stylex.processStylexRules(rules as Parameters<typeof stylex.processStylexRules>[0]) };
}

/** `@editor-components/react` installed in the app: its package.json and tokens.stylex where its exports say, as JavaScript. */
async function install() {
  const manifest = JSON.parse(readFileSync(join(react, "package.json"), "utf8"));
  const entry: string = manifest.exports["./tokens.stylex"].default;
  const pkg = join(app, "node_modules/@editor-components/react");
  const source = join(react, "src/styles/tokens.stylex.ts");
  const js = await transformAsync(readFileSync(source, "utf8"), { filename: source, babelrc: false, configFile: false, presets: ["@babel/preset-typescript"] });
  mkdirSync(dirname(join(pkg, entry)), { recursive: true });
  writeFileSync(join(pkg, "package.json"), JSON.stringify({ name: manifest.name, type: "module", exports: { "./tokens.stylex": entry } }));
  writeFileSync(join(pkg, entry), js?.code ?? "");
  return join(pkg, entry);
}

test("tokens.stylex compiles to the editor's variables", async () => {
  const file = await install();
  const { code, css } = await compile(readFileSync(file, "utf8"), file);
  expect(code).not.toMatch(/defineVars\(/);
  expect(code).toContain('"--editor-font-size": "var(--editor-font-size)"');
  expect(css).toMatch(/--editor-font-size:1rem/);
  expect(css).toMatch(/--editor-block-gap:0\.125rem/);
  // A token with no default is there too, left unset, so a read of it falls back.
  expect(code).toContain('"--editor-page-wide-width": "var(--editor-page-wide-width)"');
  expect(css).toMatch(/--editor-page-wide-width:initial/);
});

test("the Styling page's StyleX sample compiles", async () => {
  await install();
  const page = readFileSync(join(root, "apps/site/content/docs/styling/index.mdx"), "utf8");
  const sample = /^## StyleX$[\s\S]*?^```tsx[^\n]*\n([\s\S]*?)^```$/m.exec(page)?.[1];
  expect(sample, "the Styling page has a StyleX section with a tsx sample").toBeTruthy();
  const { code, css } = await compile(sample ?? "", join(app, "components/editor.tsx"));
  expect(code).not.toMatch(/stylex\.(create|defineVars)\(/);
  // A token reads its own variable, so a value set in tokens.css or on an ancestor reaches it.
  expect(css).toMatch(/font-size:var\(--editor-font-size\)/);
  expect(css).toMatch(/margin-block:var\(--editor-block-gap\)/);
});
