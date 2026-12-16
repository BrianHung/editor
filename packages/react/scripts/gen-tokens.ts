/*
 * Writes the token manifest, src/styles/tokens.ts, out as src/styles/tokens.css (the defaults) and
 * src/styles/tokens.stylex.ts (the same names for StyleX):
 *
 *   npm run gen:tokens -w @editor-components/react
 *
 * test/tokens.test.ts fails when either is out of date.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const NOTE = "Generated from tokens.ts by `npm run gen:tokens -w @editor-components/react`; edit that file, not this one.";

/** The order of the layers every stylesheet the packages ship is in: tokens first, so any token you set wins. */
const LAYERS = [
  "tokens",
  "base",
  "toc",
  "block-selection",
  "autocomplete",
  "extensions",
  "code-block",
  "mermaid",
  "collaboration",
  "mentions",
  "page",
  "table",
  "math",
  "media",
  "embed",
  "columns",
  "comments",
  "review",
  "message",
  "styles",
];

// Imported by its URL: node runs this file as it is, so the manifest's `.ts` must be named, which
// TypeScript refuses in a static import unless it emits nothing (`allowImportingTsExtensions`).
const { defaultTokens }: typeof import("../src/styles/tokens") = await import(new URL("../src/styles/tokens.ts", import.meta.url).href);

type Entry = string | readonly [name: string, value: string];

/** `text` as a comment at `indent`, wrapped at 100 columns. */
function comment(text: string, indent: string): string {
  const lines: string[] = [];
  let line = `${indent}/*`;
  for (const word of text.split(" ")) {
    if (line.length + word.length + 1 > 100 && line.trim() !== "/*") {
      lines.push(line);
      line = `${indent}  `;
    }
    line += ` ${word}`;
  }
  lines.push(`${line} */`);
  return lines.join("\n");
}

/** tokens.css: the layers' order, then each default on the root, under the comment that explains it. */
export function tokensCss(entries: readonly Entry[] = defaultTokens): string {
  const body = entries.map((entry) => (typeof entry === "string" ? comment(entry, "    ") : `    ${entry[0]}: ${entry[1]};`));
  return [
    comment(
      `${NOTE} The editor's style, as component tokens. Every part reads these; set any of them on an ancestor (or :root) to restyle it. Defaults follow the light or dark color scheme. Every token is in the \`editor-components.tokens\` layer, so one you set yourself, on :root or closer, wins.`,
      "",
    ),
    `@layer ${LAYERS.map((layer) => `editor-components.${layer}`).join(",\n  ")};`,
    "",
    "@layer editor-components.tokens {",
    "  :where(:root) {",
    ...body,
    "  }",
    "}",
    "",
  ].join("\n");
}

/** `stylex.defineVars` with the same names and defaults, so a StyleX style and tokens.css read the same variables. */
export function tokensStylex(entries: readonly Entry[] = defaultTokens): string {
  const lines = entries.flatMap((entry) => (typeof entry === "string" ? [] : [`  ${JSON.stringify(entry[0])}: ${JSON.stringify(entry[1])},`]));
  return [
    `/* ${NOTE} */`,
    'import * as stylex from "@stylexjs/stylex";',
    "",
    '/** The editor\'s tokens for StyleX, named as in tokens.css: `color: tokens["--editor-foreground"]`. */',
    `export const tokens = stylex.defineVars({\n${lines.join("\n")}\n});`,
    "",
  ].join("\n");
}

const styles = join(dirname(fileURLToPath(import.meta.url)), "../src/styles");
export const CSS = join(styles, "tokens.css");
export const STYLEX = join(styles, "tokens.stylex.ts");

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(CSS, tokensCss());
  writeFileSync(STYLEX, tokensStylex());
  console.log(`wrote ${CSS} and ${STYLEX}`);
}
