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

// Imported by its URL: node runs this file as it is, so the manifest's `.ts` must be named, which
// TypeScript refuses in a static import unless it emits nothing (`allowImportingTsExtensions`).
const { tokenGroups }: typeof import("../src/styles/tokens") = await import(new URL("../src/styles/tokens.ts", import.meta.url).href);
const { LAYERS }: typeof import("./layers") = await import(new URL("./layers.ts", import.meta.url).href);

type TokenGroup = (typeof tokenGroups)[number];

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

/** A token in tokens.css: its default under its doc, or, left unset, a comment on what it is and falls back to. */
function tokenCss({ name, value, fallback, reads, doc }: TokenGroup["tokens"][number]): string[] {
  if (value !== undefined) return [...(doc ? [comment(doc, "    ")] : []), `    ${name}: ${value};`];
  const unset = `${name} (unset${fallback ? `; falls back to ${fallback}` : reads ? `; parts read ${reads}` : ""})`;
  return [comment(doc ? `${unset}: ${doc}` : `${unset}.`, "    ")];
}

/** A group in tokens.css: its heading, then each token. */
const groupCss = (group: TokenGroup): string[] => [comment(`# ${group.heading}`, "    "), ...group.tokens.flatMap(tokenCss)];

/** tokens.css: the layers' order, then each group's defaults on the root, under the comments that explain them. */
export function tokensCss(groups: readonly TokenGroup[] = tokenGroups): string {
  const body = groups.map(groupCss).flatMap((lines, i) => (i ? ["", ...lines] : lines));
  return [
    comment(
      `${NOTE} The editor's style, as component tokens. Every part reads these; set any of them on an ancestor (or :root) to restyle it. Defaults read shadcn/ui's theme variables where the page has them, and are dark under shadcn's \`.dark\`. Every token is in the \`editor-components.tokens\` layer, so one you set yourself, on :root or closer, wins.`,
      "",
    ),
    `@layer ${LAYERS.map((layer) => `editor-components.${layer}`).join(", ")};`,
    "",
    "@layer editor-components.tokens {",
    "  :where(:root) {",
    ...body,
    "  }",
    "",
    comment("# Under shadcn/ui's dark theme: the class `.dark` on the root or any element above the editor.", "  "),
    "  :where(.dark) {",
    ...groups.flatMap((group) => group.tokens.flatMap(({ name, dark }) => (dark === undefined ? [] : [`    ${name}: ${dark};`]))),
    "  }",
    "}",
    "",
  ].join("\n");
}

/**
 * A token's default for StyleX, whose variables take no class condition: light and dark in one
 * `light-dark()`, and an unset token `initial`, the value that leaves it unset, so a read falls back.
 */
const stylexValue = ({ value, dark }: TokenGroup["tokens"][number]) =>
  value === undefined ? "initial" : dark === undefined ? value : `light-dark(${value}, ${dark})`;

/** `stylex.defineVars` with every token and its default, so a StyleX style and tokens.css read the same variables. */
export function tokensStylex(groups: readonly TokenGroup[] = tokenGroups): string {
  const lines = groups.flatMap((group) => group.tokens.map((token) => `  ${JSON.stringify(token.name)}: ${JSON.stringify(stylexValue(token))},`));
  return [
    `/* ${NOTE} */`,
    'import * as stylex from "@stylexjs/stylex";',
    "",
    '/** The editor\'s tokens for StyleX, named as in tokens.css: `fontSize: tokens["--editor-font-size"]`. */',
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
