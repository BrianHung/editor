// Fails when a stylesheet the packages ship breaks the rules in scripts/css.mjs: it opens with the
// layers' order, every rule is in its file's layer under `editor-components`, the parts content.css
// is written from hard-code no color but through a token, each look (notion.css, linear.css…) only sets
// --editor-* tokens on its own .style-<id> root, every --editor-* name anything sets or reads is in the
// token manifest, every token in it is one a part or the registry uses, each read falls back as the
// manifest declares, and content.css is up to date with them.
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { execFileSync } from "node:child_process";
import { contentCss, isEditorToken, lintStylesheet, root, stylesheets, undeclaredTokens } from "./css.mjs";
import { tokenGroups } from "../packages/react/src/styles/tokens.ts";
import { misreadFallbacks, usedTokens } from "./rules.ts";

const problems = [];
for (const sheet of stylesheets()) {
  const name = relative(root, sheet.path);
  for (const problem of lintStylesheet(readFileSync(sheet.path, "utf8"), sheet)) problems.push(`${name}: ${problem}`);
}
// The parts, the registry and the demo name tokens too: each must be one the manifest declares.
const code = execFileSync("git", ["ls-files", "packages/*/src/**.ts", "packages/*/src/**.tsx", "apps/demo/registry/**", "apps/demo/src/**"], {
  cwd: root,
  encoding: "utf8",
})
  .split("\n")
  .filter((file) => /\.(tsx?|css)$/.test(file) && !file.endsWith("tokens.stylex.ts"));
for (const file of code)
  for (const name of undeclaredTokens(readFileSync(`${root}/${file}`, "utf8"), isEditorToken, { comments: !file.endsWith(".css") }))
    problems.push(
      name.startsWith("--editor-outer-")
        ? `${file}: names ${name}, which the registry's scopedTokens builds for itself; set the part's scoped token`
        : `${file}: names ${name}, which the token manifest (packages/react/src/styles/tokens.ts) doesn't declare`,
    );

// Both ways: a token is one a part, the registry or theme.css uses (the looks and the demo only set
// them), and each read anywhere falls back to what the manifest declares.
const declared = new Map(tokenGroups.flatMap((group) => group.tokens.map((token) => [token.name, token])));
const isLook = (file) =>
  /^packages\/react\/src\/styles\/(notion|linear|slack|claude|chatgpt|shadcn|tokens|content)\.css$/.test(file) || file.startsWith("apps/demo/src/");
const used = new Set();
const families = [];
for (const file of [...code, ...stylesheets().map((sheet) => relative(root, sheet.path)), "packages/react/src/styles/theme.css"]) {
  const text = readFileSync(`${root}/${file}`, "utf8");
  for (const problem of misreadFallbacks(text, declared)) problems.push(`${file}: ${problem}`);
  if (isLook(file) || file.endsWith("/tokens.ts")) continue;
  const found = usedTokens(text);
  for (const name of found.names) used.add(name);
  families.push(...found.families);
}
for (const name of declared.keys())
  if (!used.has(name) && !families.some((family) => name.startsWith(family)))
    problems.push(`${name} is in the token manifest, but no part or registry item reads or sets it`);
if (readFileSync(stylesheets().at(-1).path, "utf8") !== contentCss())
  problems.push("packages/react/src/styles/content.css is out of date: run `npm run build:css`");

if (problems.length) {
  console.error(`The stylesheets break the rules in scripts/css.mjs:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`${stylesheets().length} stylesheets are layered, and content.css is up to date.`);
