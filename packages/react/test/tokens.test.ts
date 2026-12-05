// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { OUTPUT, SOURCE, tokensStylex } from "../scripts/gen-tokens";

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
