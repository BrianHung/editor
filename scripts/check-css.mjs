// Fails when a stylesheet the packages ship breaks the rules in scripts/css.mjs: it opens with the
// layers' order, every rule is in its file's layer under `editor-components`, every --editor-* name
// anything sets or reads is in the token manifest, every token in it is one a part or the registry uses, each read falls back as the
// manifest declares, its groups' headings and docs say only what is theirs, each token is grouped with
// tokens the same files use, and content.css is up to date with them.
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { execFileSync } from "node:child_process";
import { contentCss, isEditorToken, lintStylesheet, parseCss, root, stylesheets, undeclaredTokens } from "./css.mjs";
import { tokenGroups } from "../packages/react/src/styles/tokens.ts";
import { misreadFallbacks, strayTokens, tokenDocProblems, usedTokens } from "./rules.ts";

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

// Both ways: a token is one a part, the registry or theme.css uses (the looks and the demo only set
// them), and each read anywhere falls back to what the manifest declares.
const declared = new Map(tokenGroups.flatMap((group) => group.tokens.map((token) => [token.name, token])));
const isLook = (file) =>
  /^packages\/react\/src\/styles\/(tokens|content)\.css$/.test(file) ||
  /^apps\/demo\/registry\/blocks\/[\w-]+\/(notion|linear|slack|claude|chatgpt)\.css$/.test(file) ||
  file.startsWith("apps/demo/src/");
// Each token's using files: a family a file builds names in (`--editor-code-${x}`) uses all of it.
const usedIn = new Map([...declared.keys()].map((name) => [name, new Set()]));
for (const file of [...code, ...stylesheets().map((sheet) => relative(root, sheet.path)), "packages/react/src/styles/theme.css"]) {
  const text = readFileSync(`${root}/${file}`, "utf8");
  for (const problem of misreadFallbacks(text, declared)) problems.push(`${file}: ${problem}`);
  if (isLook(file) || file.endsWith("/tokens.ts")) continue;
  const found = usedTokens(text);
  for (const [name, files] of usedIn) if (found.names.has(name) || found.families.some((family) => name.startsWith(family))) files.add(file);
}
for (const [name, files] of usedIn) if (!files.size) problems.push(`${name} is in the token manifest, but no part or registry item reads or sets it`);

// A look that draws a list's markers itself, a counter in `::before`, leaves the browser's off for
// that kind of list: setting `list-style` too draws a second marker beside each item ("a. a.").
const listKind = (selector) => (/\bol\b|"ordered"/.test(selector) ? "numbered" : /\bul\b|"bullet"/.test(selector) ? "bulleted" : null);
for (const file of code.filter((file) => /^apps\/demo\/registry\/blocks\/.*\.css$/.test(file))) {
  const drawn = new Set();
  const native = [];
  const walk = (nodes, selector) => {
    for (const node of nodes) {
      if (node.type === "block") walk(node.nodes, node.prelude.startsWith("@") ? selector : node.prelude);
      if (node.type !== "declaration" || !selector) continue;
      const kind = listKind(selector);
      if (!kind) continue;
      if (node.property === "content" && /::before/.test(selector) && /counter\(/.test(node.value)) drawn.add(kind);
      if (/^list-style(-type)?$/.test(node.property) && !/^none\b/.test(node.value)) native.push([kind, selector.replace(/\s+/g, " ")]);
    }
  };
  walk(parseCss(readFileSync(`${root}/${file}`, "utf8")), null);
  for (const [kind, selector] of native)
    if (drawn.has(kind)) problems.push(`${file}: draws ${kind} lists' markers in ::before, and \`${selector.slice(-90)}\` turns the browser's on too`);
}

// The token docs, which tokens.css publishes, and the grouping they describe.
const manifest = "packages/react/src/styles/tokens.ts";
for (const problem of tokenDocProblems(tokenGroups)) problems.push(`${manifest}: ${problem}`);
for (const problem of strayTokens(tokenGroups, usedIn)) problems.push(`${manifest}: ${problem}`);
if (readFileSync(stylesheets().at(-1).path, "utf8") !== contentCss())
  problems.push("packages/react/src/styles/content.css is out of date: run `npm run build:css`");

if (problems.length) {
  console.error(`The stylesheets break the rules in scripts/css.mjs:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`${stylesheets().length} stylesheets are layered, and content.css is up to date.`);
