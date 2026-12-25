// Fails when a stylesheet the packages ship breaks the rules in scripts/css.mjs: it opens with the
// layers' order, every rule is in its file's layer under `editor-components`, every --editor-* name
// anything sets or reads is in the token manifest, every token in it is one a part or the registry uses, each read falls back as the
// manifest declares, its groups' headings and docs say only what is theirs, each token is grouped with
// tokens the same files use; no package ships any other stylesheet; no stylesheet says !important;
// and the looks and the registry's parts keep to check-css-looks.mjs's rules.
import { readFileSync } from "node:fs";
import { cssExports, packageDirs } from "./css.mjs";
import { relative } from "node:path";
import { execFileSync } from "node:child_process";
import { isEditorToken, lintStylesheet, root, stylesheets, undeclaredTokens } from "./css.mjs";
import postcss from "postcss";
import { tokenGroups } from "../packages/react/src/styles/tokens.ts";
import { lookProblems } from "./check-css-looks.mjs";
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
  /^packages\/react\/src\/styles\/tokens\.css$/.test(file) ||
  /^apps\/demo\/registry\/blocks\/[\w-]+\/(notion|linear|slack|claude|chatgpt)\.css$/.test(file) ||
  file.startsWith("apps/demo/src/");
// Each token's using files: a family a file builds names in (`--editor-code-${x}`) uses all of it, and
// a theme.css utility a file names (`rounded-editor-popup`) uses the tokens the utility reads.
const usedIn = new Map([...declared.keys()].map((name) => [name, new Set()]));
const utilities = [...readFileSync(`${root}/packages/react/src/styles/theme.css`, "utf8").matchAll(/^\s*--[a-z]+(?:-weight)?-(editor[\w-]*):\s*(.*);$/gm)].map(
  ([, utility = "", value = ""]) => ({ pattern: new RegExp(`-${utility}(?![\\w-])`), tokens: [...value.matchAll(/--editor-[\w-]*\w/g)].map((m) => m[0]) }),
);
for (const file of [...code, ...stylesheets().map((sheet) => relative(root, sheet.path)), "packages/react/src/styles/theme.css"]) {
  const text = readFileSync(`${root}/${file}`, "utf8");
  for (const problem of misreadFallbacks(text, declared)) problems.push(`${file}: ${problem}`);
  if (isLook(file) || file.endsWith("/tokens.ts")) continue;
  const found = usedTokens(text);
  if (!file.endsWith("theme.css")) for (const { pattern, tokens } of utilities) if (pattern.test(text)) for (const name of tokens) found.names.add(name);
  for (const [name, files] of usedIn) if (found.names.has(name) || found.families.some((family) => name.startsWith(family))) files.add(file);
}
for (const [name, files] of usedIn) if (!files.size) problems.push(`${name} is in the token manifest, but no part or registry item reads or sets it`);

// The looks, read as syntax trees (check-css-looks.mjs): each is its variables, its classes, and the
// few rules no class can write; the registry's parts write out no color or length.
const looks = lookProblems();
problems.push(...looks.problems);

// No stylesheet turns the layers' order around.
for (const sheet of stylesheets())
  postcss.parse(readFileSync(sheet.path, "utf8")).walkDecls((decl) => {
    if (decl.important)
      problems.push(`${relative(root, sheet.path)}: \`${decl.parent.selector ?? ""} { ${decl.prop} }\` says !important, which turns the layers' order around`);
  });

// The token docs, which tokens.css publishes, and the grouping they describe.
const manifest = "packages/react/src/styles/tokens.ts";
for (const problem of tokenDocProblems(tokenGroups)) problems.push(`${manifest}: ${problem}`);
// The table of contents sets its entries' depth and reads it alone; the text no longer restyles its entries.
const ownedByOnePart = new Set(["--editor-toc-depth"]);
for (const problem of strayTokens(tokenGroups, usedIn, ownedByOnePart)) problems.push(`${manifest}: ${problem}`);
// The packages ship no CSS but the tokens: what editing needs the editor sets on its elements.
const shipped = new Set(["@editor-components/react ./tokens.css", "@editor-components/react ./theme.css", "@editor-components/math ./katex.css"]);
for (const dir of packageDirs()) {
  const manifest = JSON.parse(readFileSync(`${dir}/package.json`, "utf8"));
  for (const [subpath] of cssExports(manifest))
    if (!shipped.has(`${manifest.name} ${subpath}`)) problems.push(`${manifest.name} exports ${subpath}: the packages ship no stylesheet but the tokens`);
}

if (problems.length) {
  console.error(`The stylesheets break the rules in scripts/css.mjs:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(
  `${stylesheets().length} stylesheet is layered, and the packages ship no other; the looks' own rules take ${[...looks.own].map(([look, n]) => `${look} ${n}`).join(", ")} lines.`,
);
