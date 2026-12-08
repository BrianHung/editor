// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test } from "vitest";
import { OUTPUT, parseTokens, SOURCE, tokensStylex } from "../scripts/gen-tokens";

test("the StyleX tokens are tokens.css's names and defaults, comments and line breaks aside", () => {
  const css =
    ":where(:root) {\n  /* The text */\n  --editor-foreground: light-dark(#171717, #fafafa);\n  /* Unset: --editor-placeholder */\n  --editor-menu-shadow: 0 1px 2px a,\n    0 2px 4px b;\n}";
  expect(tokensStylex(css)).toContain(
    'export const tokens = stylex.defineVars({\n  "--editor-foreground": "light-dark(#171717, #fafafa)",\n  "--editor-menu-shadow": "0 1px 2px a, 0 2px 4px b",\n});',
  );
});

test("tokens.stylex.ts is up to date with tokens.css: run `npm run gen:tokens -w @editor-components/react`", () => {
  expect(readFileSync(OUTPUT, "utf8")).toBe(tokensStylex(readFileSync(SOURCE, "utf8")));
});

// A custom property resolves where it is declared: one set at the root from another token
// (`--editor-x: var(--editor-y)`) keeps the root's --editor-y, and a style's own value for it never
// reaches --editor-x. A token that follows another is left unset and falls back where it is used.
test.each([SOURCE, join(dirname(SOURCE), "shadcn.css")])("no token in %s is set from another", (file) => {
  const copies = parseTokens(readFileSync(file, "utf8")).filter(([name, value]) => name.startsWith("--editor-") && value.includes("var(--editor-"));
  expect(copies).toEqual([]);
});
