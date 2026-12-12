/*
 * Writes the tokens in src/styles/tokens.css out for StyleX, as src/styles/tokens.stylex.ts:
 *
 *   npm run gen:tokens -w @editor-components/react
 *
 * test/tokens.test.ts fails when the file is out of date.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HEADER = "Generated from tokens.css by `npm run gen:tokens -w @editor-components/react`; edit that file, not this one.";

/** The custom properties `tokens.css` sets, in order, with their values. */
export function parseTokens(css: string): [name: string, value: string][] {
  const body = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return [...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((match) => [match[1]!, match[2]!.trim().replace(/\s+/g, " ")]);
}

/** `stylex.defineVars` with the same names and defaults, so a StyleX style and tokens.css read the same variables. */
export function tokensStylex(css: string): string {
  const lines = parseTokens(css).map(([name, value]) => `  ${JSON.stringify(name)}: ${JSON.stringify(value)},`);
  return [
    `/* ${HEADER} */`,
    'import * as stylex from "@stylexjs/stylex";',
    "",
    '/** The editor\'s tokens for StyleX, named as in tokens.css: `color: tokens["--editor-foreground"]`. */',
    `export const tokens = stylex.defineVars({\n${lines.join("\n")}\n});`,
    "",
  ].join("\n");
}

const styles = join(dirname(fileURLToPath(import.meta.url)), "../src/styles");
export const SOURCE = join(styles, "tokens.css");
export const OUTPUT = join(styles, "tokens.stylex.ts");

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(OUTPUT, tokensStylex(readFileSync(SOURCE, "utf8")));
  console.log(`wrote ${OUTPUT}`);
}
