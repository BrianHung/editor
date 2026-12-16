// Fails when a stylesheet the packages ship breaks the rules in scripts/css.mjs: it opens with the
// layers' order, every rule is in its file's layer under `editor-components`, the parts content.css
// is written from hard-code no color but through a token, each look (notion.css, linear.css…) only sets
// --editor-* tokens on its own .style-<id> root, every --editor-* name anything sets or reads is in the
// token manifest, and content.css is up to date with them.
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { execFileSync } from "node:child_process";
import { contentCss, isEditorToken, lintStylesheet, root, stylesheets, undeclaredTokens } from "./css.mjs";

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
    problems.push(`${file}: names ${name}, which the token manifest (packages/react/src/styles/tokens.ts) doesn't declare`);
if (readFileSync(stylesheets().at(-1).path, "utf8") !== contentCss())
  problems.push("packages/react/src/styles/content.css is out of date: run `npm run build:css`");

if (problems.length) {
  console.error(`The stylesheets break the rules in scripts/css.mjs:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`${stylesheets().length} stylesheets are layered, and content.css is up to date.`);
