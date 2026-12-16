// Fails when a stylesheet the packages ship breaks the rules in scripts/css.mjs: it opens with the
// layers' order, every rule is in its file's layer under `editor-components`, the parts content.css
// is written from hard-code no color but through a token, each look (notion.css, linear.css…) only sets
// --editor-* tokens on its own .style-<id> root, and content.css is up to date with them.
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { contentCss, lintStylesheet, root, stylesheets } from "./css.mjs";

const problems = [];
for (const sheet of stylesheets()) {
  const name = relative(root, sheet.path);
  for (const problem of lintStylesheet(readFileSync(sheet.path, "utf8"), sheet)) problems.push(`${name}: ${problem}`);
}
if (readFileSync(stylesheets().at(-1).path, "utf8") !== contentCss())
  problems.push("packages/react/src/styles/content.css is out of date: run `npm run build:css`");

if (problems.length) {
  console.error(`The stylesheets break the rules in scripts/css.mjs:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`${stylesheets().length} stylesheets are layered, and content.css is up to date.`);
